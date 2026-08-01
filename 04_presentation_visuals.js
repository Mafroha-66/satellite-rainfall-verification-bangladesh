/**********************************************************************
 *  RMetS PRESENTATION VISUALS
 *  (1) POD heatmap-style table (region × product) — one-glance story
 *  (2) Per-region POD as grouped bar chart
 *  (3) Spatial POD map (per-pixel detection skill) for one product
 *
 *  Run AFTER you have the verification numbers. This makes the
 *  SLIDE visuals — not needed for the abstract.
 *
 *  Author: Mafroha Somiya
 **********************************************************************/

// ====================================================================
//  PART A — HEATMAP TABLE from your ALREADY-COMPUTED numbers
// ====================================================================
// Paste your POD @P99 values here (from the runs you did).
// This avoids re-running the heavy computation — just visualises.

var podP99 = [
  // region,          CHIRPS, GSMaP, PERSIANN, ERA5
  ['Haor_Sylhet',      0.44,  0.56,  0.07,     0.18],
  ['Coastal_SW',       0.26,  0.66,  0.00,     0.28],
  ['Barind_NW',        0.36,  0.57,  0.09,     0.21],
  ['Central_FP',       0.35,  0.43,  0.04,     0.24]
];

// Build a FeatureCollection for a grouped bar chart
var prods = ['CHIRPS','GSMaP','PERSIANN','ERA5'];
var feats = podP99.map(function(row){
  var d = {region: row[0]};
  for (var i=0;i<prods.length;i++){ d[prods[i]] = row[i+1]; }
  return ee.Feature(null, d);
});
var fc = ee.FeatureCollection(feats);

print('⭐ POD @P99 — grouped by region (your slide chart):');
print(ui.Chart.feature.byFeature(fc, 'region', prods)
  .setChartType('ColumnChart')
  .setOptions({
    title: 'Detection of 99th-percentile rainfall (POD) by region',
    hAxis: {title: 'Region'},
    vAxis: {title: 'POD (1 = perfect)', viewWindow:{min:0,max:0.8}},
    colors: ['#1f77b4','#2ca02c','#d62728','#ff7f0e'],
    bar: {groupWidth: '70%'}
  }));

// Heatmap-style table (color the reader's eye to the low PERSIANN row)
print('⭐ POD @P99 table (low = red-flag products):');
print(ui.Chart.feature.byFeature(fc, 'region', prods)
  .setChartType('Table'));

// ====================================================================
//  PART B — SPATIAL POD MAP (per-pixel detection skill)
// ====================================================================
// Shows WHERE each product detects extreme rain well vs poorly.
// This is the most "unique" visual — few conference talks show it.

var Y_START = 2015, Y_END = 2024;   // lighter period for the map
var S = Y_START+'-01-01', E=(Y_END+1)+'-01-01';

var bd = ee.FeatureCollection('FAO/GAUL/2015/level0')
           .filter(ee.Filter.eq('ADM0_NAME','Bangladesh'));
var geom = bd.geometry();
Map.centerObject(geom, 6);

// daily IMERG (reference) and one candidate (CHIRPS shown; swap as needed)
var imergHH = ee.ImageCollection('NASA/GPM_L3/IMERG_V07').select('precipitation')
                .filterDate(S,E);
var chirps = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY').select('precipitation')
               .filterDate(S,E);

var nDays = ee.Number(ee.Date(E).difference(ee.Date(S),'day')).round();
var dayOff = ee.List.sequence(0,nDays.subtract(1));

var imergDaily = ee.ImageCollection.fromImages(dayOff.map(function(k){
  var d0=ee.Date(S).advance(k,'day');
  return imergHH.filterDate(d0,d0.advance(1,'day')).mean().multiply(24)
          .rename('ref').set('system:time_start',d0.millis());
}));

// pair each day: reference + candidate, aligned by date
var chirpsDaily = chirps.map(function(i){return i.rename('cand');});

// join by date
var joined = ee.Join.saveFirst({matchKey:'m'}).apply({
  primary: imergDaily,
  secondary: chirpsDaily,
  condition: ee.Filter.maxDifference({
    difference: 12*3600*1000, // 12 h
    leftField:'system:time_start', rightField:'system:time_start'})
});

// per-pixel 95th percentile of reference
var refP95 = imergDaily.select('ref').reduce(ee.Reducer.percentile([95])).rename('thr');

// per-pixel hits and misses to build POD map
var pairs = ee.ImageCollection(joined).map(function(f){
  var ref = ee.Image(f).select('ref');
  var cand = ee.Image(ee.Feature(f).get('m')).select('cand');
  var rExt = ref.gte(refP95);
  var cExt = cand.gte(refP95);
  return rExt.and(cExt).rename('H')
         .addBands(rExt.and(cExt.not()).rename('M'));
});

var Hsum = pairs.select('H').sum();
var Msum = pairs.select('M').sum();
var podMap = Hsum.divide(Hsum.add(Msum)).rename('POD');

Map.addLayer(podMap.clip(geom),
  {min:0, max:0.8, palette:['#d73027','#fee08b','#1a9850']},  // red=poor, green=good
  'CHIRPS POD map (95th pctl)', true);

print('Spatial POD map added — red = poor detection, green = good.');
print('Swap CHIRPS for another product to compare maps.');

/**********************************************************************
 *  NOTES
 *  ------------------------------------------------------------------
 *  1. PART A uses your ALREADY-COMPUTED numbers — instant, no heavy run.
 *     Just edit podP99 if you refine the values.
 *
 *  2. PART B (spatial map) re-computes, so it's heavier. If it times
 *     out, shorten period (Y_START=2018) or comment PART B out.
 *
 *  3. The spatial POD map is the "unique" visual — export it:
 *     Export.image.toDrive({image: podMap.clip(geom).visualize(
 *       {min:0,max:0.8,palette:['#d73027','#fee08b','#1a9850']}),
 *       description:'CHIRPS_POD_map', region:geom, scale:5000,
 *       maxPixels:1e10});
 *
 *  4. Make 4 maps (one per product) -> a 2x2 panel slide. Very strong.
 **********************************************************************/
