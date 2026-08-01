/**********************************************************************
 *  RMetS VERSION — DETECTION SKILL OF SATELLITE RAINFALL PRODUCTS
 *  Categorical verification (POD/FAR/CSI/bias/corr) vs IMERG,
 *  ALL 4 hydro-climatic regions in ONE run.  Observing-system framing.
 *
 *  DIFFERENT from JURS (which was population exposure).
 *  Author: Mafroha Somiya
 *
 *  Paste into https://code.earthengine.google.com and press Run.
 *  Wait — 4 regions x 4 products x 15 years is heavy (~10-20 min).
 **********************************************************************/

// ====================================================================
// ⚙️  SETTINGS
// ====================================================================
var Y_START = 2010;
var Y_END   = 2024;
var PCTLS   = [95, 99];

var regions = ee.FeatureCollection([
  ee.Feature(ee.Geometry.Rectangle([90.9,24.5,91.9,25.2]), {name:'Haor_Sylhet'}),
  ee.Feature(ee.Geometry.Rectangle([89.0,21.8,90.0,22.6]), {name:'Coastal_SW'}),
  ee.Feature(ee.Geometry.Rectangle([88.3,24.5,89.2,25.3]), {name:'Barind_NW'}),
  ee.Feature(ee.Geometry.Rectangle([89.7,23.5,90.7,24.3]), {name:'Central_FP'})
]);
Map.centerObject(regions, 6);
Map.addLayer(regions, {color:'red'}, 'Regions');

var REGION_NAMES = ['Haor_Sylhet','Coastal_SW','Barind_NW','Central_FP'];

// ====================================================================
// 1.  DAILY PRODUCTS (mm, band 'p')
// ====================================================================
var S = Y_START+'-01-01', E = (Y_END+1)+'-01-01';

var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').select('precipitation')
               .filterDate(S,E).map(function(i){return i.rename('p');});
var persiann = ee.ImageCollection('NOAA/PERSIANN-CDR').select('precipitation')
               .filterDate(S,E).map(function(i){return i.rename('p');});
var era5 = ee.ImageCollection('ECMWF/ERA5_LAND/DAILY_AGGR')
               .select('total_precipitation_sum').filterDate(S,E)
               .map(function(i){return i.multiply(1000).rename('p')
                    .copyProperties(i,['system:time_start']);});

var imergHH = ee.ImageCollection('NASA/GPM_L3/IMERG_V07').select('precipitation')
                .filterDate(S,E);
var gsmapH = ee.ImageCollection('JAXA/GPM_L3/GSMaP/v8/operational')
               .select('hourlyPrecipRate').filterDate(S,E);

var nDays = ee.Number(ee.Date(E).difference(ee.Date(S),'day')).round();
var dayOff = ee.List.sequence(0, nDays.subtract(1));

var imergDaily = ee.ImageCollection.fromImages(dayOff.map(function(k){
  var d0=ee.Date(S).advance(k,'day');
  return imergHH.filterDate(d0,d0.advance(1,'day')).mean().multiply(24)
          .rename('p').set('system:time_start',d0.millis());
}));
var gsmapDaily = ee.ImageCollection.fromImages(dayOff.map(function(k){
  var d0=ee.Date(S).advance(k,'day');
  return gsmapH.filterDate(d0,d0.advance(1,'day')).sum()
          .rename('p').set('system:time_start',d0.millis());
}));

var CANDS = [
  {name:'CHIRPS',   coll:chirps},
  {name:'GSMaP',    coll:gsmapDaily},
  {name:'PERSIANN', coll:persiann},
  {name:'ERA5',     coll:era5}
];

// ====================================================================
// 2.  REGION-MEAN DAILY SERIES
// ====================================================================
function series(coll, region){
  var g = region.geometry();
  return coll.map(function(img){
    var v = img.reduceRegion({reducer:ee.Reducer.mean(), geometry:g,
              scale:10000, maxPixels:1e9, bestEffort:true}).get('p');
    return ee.Feature(null,{v:v});
  }).aggregate_array('v');
}

// ====================================================================
// 3.  CATEGORICAL VERIFICATION  (length-aligned)
// ====================================================================
function verify(refList, candList, pctl){
  refList=ee.List(refList); candList=ee.List(candList);
  var n = refList.size().min(candList.size());
  refList = refList.slice(0, n);
  candList = candList.slice(0, n);
  var thr = ee.Number(ee.Array(refList)
              .reduce(ee.Reducer.percentile([pctl]),[0]).get([0]));
  var idx = ee.List.sequence(0, refList.size().subtract(1));
  var tab = idx.map(function(i){
    i=ee.Number(i);
    var r=ee.Number(refList.get(i)).gte(thr);
    var c=ee.Number(candList.get(i)).gte(thr);
    return ee.Dictionary({H:r.and(c), M:r.and(c.not()), F:r.not().and(c)});
  });
  function s(k){return ee.Number(tab.iterate(function(d,a){
    return ee.Number(a).add(ee.Number(ee.Dictionary(d).get(k)));},0));}
  var H=s('H'),M=s('M'),F=s('F');
  return ee.Dictionary({
    POD:  H.divide(H.add(M)),
    FAR:  F.divide(H.add(F)),
    CSI:  H.divide(H.add(M).add(F)),
    BIAS: H.add(F).divide(H.add(M))
  });
}

// ====================================================================
// 4.  ⭐ RUN ALL REGIONS -> ONE FEATURE TABLE
// ====================================================================
// Each row = region x product x percentile, with POD/FAR/CSI/BIAS.
var rows = ee.FeatureCollection(
  REGION_NAMES.map(function(rname){
    var reg = ee.Feature(regions.filter(ee.Filter.eq('name', rname)).first());
    var refVals = series(imergDaily, reg);

    var perProduct = CANDS.map(function(cd){
      var candVals = series(cd.coll, reg);
      var perPctl = PCTLS.map(function(p){
        var m = ee.Dictionary(verify(refVals, candVals, p));
        return ee.Feature(null, {
          region : rname,
          product: cd.name,
          pctl   : 'P'+p,
          POD : ee.Number(m.get('POD')).multiply(100).round().divide(100),
          FAR : ee.Number(m.get('FAR')).multiply(100).round().divide(100),
          CSI : ee.Number(m.get('CSI')).multiply(100).round().divide(100),
          BIAS: ee.Number(m.get('BIAS')).multiply(100).round().divide(100)
        });
      });
      return ee.FeatureCollection(perPctl);
    });
    return ee.FeatureCollection(perProduct).flatten();
  })
).flatten();

// ---- TABLE 1: POD at P95 and P99 (the headline) ----
print('⭐ FULL VERIFICATION TABLE (all regions, all products):');
print(ui.Chart.feature.byFeature(rows, 'product', ['POD'])
  .setChartType('Table'));

// Separate readable tables per region
REGION_NAMES.forEach(function(rname){
  var sub = rows.filter(ee.Filter.eq('region', rname));
  print('── ' + rname + ' ──');
  print(ui.Chart.feature.byFeature(sub, 'product', ['POD','FAR','CSI','BIAS'])
    .setChartType('Table')
    .setOptions({title: rname + ' (rows: CHIRPS/GSMaP/PERSIANN/ERA5 × P95,P99)'}));
});

// ---- Raw arrays fallback (if tables don't render) ----
print('region  :', rows.aggregate_array('region'));
print('product :', rows.aggregate_array('product'));
print('pctl    :', rows.aggregate_array('pctl'));
print('POD     :', rows.aggregate_array('POD'));
print('CSI     :', rows.aggregate_array('CSI'));

// ====================================================================
// 5.  CORRELATION per region x product
// ====================================================================
REGION_NAMES.forEach(function(rname){
  var reg = ee.Feature(regions.filter(ee.Filter.eq('name', rname)).first());
  var refVals = series(imergDaily, reg);
  CANDS.forEach(function(cd){
    var candVals = series(cd.coll, reg);
    var n = ee.List(refVals).size().min(ee.List(candVals).size());
    var rL = ee.List(refVals).slice(0,n), cL = ee.List(candVals).slice(0,n);
    var fc = ee.FeatureCollection(rL.zip(cL).map(function(pr){
      pr=ee.List(pr);
      return ee.Feature(null,{ref:pr.get(0), cand:pr.get(1)});
    }));
    print('corr ' + rname + ' — ' + cd.name,
      fc.reduceColumns(ee.Reducer.pearsonsCorrelation(), ['ref','cand']));
  });
});

// ====================================================================
// 6.  EXPORT (dorkar hole // tule dao)
// ====================================================================
// Export.table.toDrive({collection: rows, description:'RMetS_verification',
//   folder:'RMetS', fileFormat:'CSV',
//   selectors:['region','product','pctl','POD','FAR','CSI','BIAS']});

/**********************************************************************
 *  ⚠️  NOTES
 *  ------------------------------------------------------------------
 *  1. Ek Run-e CHAR REGION-i hobe. Region bodlanor dorkar nai.
 *
 *  2. DHIR — 4 region x 4 product x 15 yr. 10-20 min lagte pare.
 *     'Computing...' dekhle opekkha koro. Timeout hole:
 *        - Y_START = 2015 koro (10 yr, druto)
 *        - ba PCTLS = [95] koro (ekta pctl)
 *
 *  3. ⭐ Section 4-e protita region-er ekta kore TABLE ashbe:
 *     row = product, column = POD/FAR/CSI/BIAS.
 *     Screenshot nao — RMetS abstract-er jonno eta-i lagbe.
 *
 *  4. POD @P95 theke @P99-e neme gele = core message.
 *     Region-e region-e POD alada hole = "skill depends on region".
 *
 *  5. Table na dekhale niche raw array (region/product/POD) theke
 *     pore nite parbe.
 *
 *  6. Ei sonkha (POD/FAR/CSI/corr) JURS-er population % theke
 *     PUROPURI ALADA. Duita abstract nirapode alada.
 **********************************************************************/
