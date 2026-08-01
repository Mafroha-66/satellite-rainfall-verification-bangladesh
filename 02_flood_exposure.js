/**********************************************************************
 *  SCRIPT B — v2   (FULL REWRITE)
 *  FLOOD EVENT MAPS + POPULATION EXPOSURE + PRODUCT DISAGREEMENT
 *
 *  KI BODLECHE v1 THEKE:
 *    ✔ scale 1000 -> 100  (WorldPop-er nijer resolution, thik gonona)
 *    ✔ 3 ta threshold ek sathe (150 / 200 / 300 mm)
 *    ✔ IMERG-er tulonay SHOTANGSHO (%) automatic hisheb
 *    ✔ MISSED + FALSE ALARM — shob product-er jonno
 *    ✔ Console-e PORISHKAR TABLE — kono click lagbe na
 *
 *  CHALANOR NIYOM:
 *    1. Puro code paste koro
 *    2. Run chapo
 *    3. Console-e 3 ta table dekhbe -> screenshot nao
 *    4. EVENT_INDEX bodle 0 -> 1 -> 2 kore abar Run
 *
 *  Author: Mafroha Somiya
 **********************************************************************/

// ====================================================================
// ⚙️  SETTINGS  —  shudhu ei duita line bodlate hobe
// ====================================================================
var EVENT_INDEX = 0;                    // <<< 0 = Sylhet, 1 = Feni, 2 = Northwest
var THRESHOLDS  = [150, 200, 300];      // mm over the whole event


// ====================================================================
// 1.  EVENT DEFINITIONS
// ====================================================================
var EVENTS = [
  {name: 'Sylhet_June2022',    start: '2022-06-14', end: '2022-06-21',
   box: [90.5, 24.2, 92.5, 25.4]},
  {name: 'Feni_August2024',    start: '2024-08-19', end: '2024-08-25',
   box: [90.9, 22.6, 92.2, 23.9]},
  {name: 'Northwest_July2020', start: '2020-07-10', end: '2020-07-17',
   box: [88.8, 24.5, 90.2, 26.0]}
];

var EV  = EVENTS[EVENT_INDEX];
var aoi = ee.Geometry.Rectangle(EV.box);

Map.centerObject(aoi, 8);
print('════════════════════════════════════════');
print('EVENT: ' + EV.name);
print('Period: ' + EV.start + '  →  ' + EV.end);
print('════════════════════════════════════════');


// ====================================================================
// 2.  FIVE RAINFALL PRODUCTS  →  EVENT TOTAL (mm)
// ====================================================================

// ---- IMERG Final Run : half-hourly mm/hr.
//      protita frame = 0.5 ghonta, tai jog kore 2 diye bhag = mm
var imergTotal = ee.ImageCollection('NASA/GPM_L3/IMERG_V07')
  .filterDate(EV.start, EV.end).select('precipitation')
  .sum().divide(2).rename('p');

// ---- CHIRPS : daily mm -> shudhu jog
var chirpsTotal = ee.ImageCollection('UCSB-CHG/CHIRPS/DAILY')
  .filterDate(EV.start, EV.end).select('precipitation')
  .sum().rename('p');

// ---- GSMaP : hourly mm/hr -> jog = mm
var gsmapTotal = ee.ImageCollection('JAXA/GPM_L3/GSMaP/v8/operational')
  .filterDate(EV.start, EV.end).select('hourlyPrecipRate')
  .sum().rename('p');

// ---- PERSIANN-CDR : daily mm -> jog
var persiannTotal = ee.ImageCollection('NOAA/PERSIANN-CDR')
  .filterDate(EV.start, EV.end).select('precipitation')
  .sum().rename('p');

// ---- ERA5-Land : daily metre -> mm
var era5Total = ee.ImageCollection('ECMWF/ERA5_LAND/DAILY_AGGR')
  .filterDate(EV.start, EV.end).select('total_precipitation_sum')
  .sum().multiply(1000).rename('p');

var PRODUCTS = [
  {name: 'IMERG',    img: imergTotal},      // <- REFERENCE (shobar age thakbe)
  {name: 'CHIRPS',   img: chirpsTotal},
  {name: 'GSMaP',    img: gsmapTotal},
  {name: 'PERSIANN', img: persiannTotal},
  {name: 'ERA5',     img: era5Total}
];

var REFERENCE = imergTotal;


// ====================================================================
// 3.  POPULATION  (WorldPop 100 m)
// ====================================================================
var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'BGD'))
  .filter(ee.Filter.eq('year', 2020))
  .mosaic();

// Ei ekta function-i shob population hisheb kore.
// scale: 100  ->  WorldPop-er nijer resolution, tai gonona thik hoy.
function popSum(maskImage) {
  return ee.Number(
    pop.updateMask(maskImage).reduceRegion({
      reducer   : ee.Reducer.sum(),
      geometry  : aoi,
      scale     : 100,          // <<< v1-e bhul kore 1000 chilo
      maxPixels : 1e11,
      bestEffort: false         // false = joto cheyechi thik totoi, ba error
    }).get('population')
  );
}

// AOI-r mot jonoshongkha — tulona korar jonno
var totalPop = popSum(ee.Image(1));
print('AOI-r mot jonoshongkha:', totalPop);


// ====================================================================
// 4.  ⭐ EXPOSURE TABLE  —  shob product × shob threshold
// ====================================================================
// Protita threshold-e: koto manush warning zone-e porbe,
// ar IMERG-er tulonay seta koto shotangsho.

var exposureRows = [];

THRESHOLDS.forEach(function(thr) {

  // age reference-er shongkha ber koro
  var refPop = popSum(REFERENCE.gte(thr));

  PRODUCTS.forEach(function(p) {
    var expo = popSum(p.img.gte(thr));

    exposureRows.push(ee.Feature(null, {
      event          : EV.name,
      threshold_mm   : thr,
      product        : p.name,
      exposed_pop    : expo.round(),
      pct_of_IMERG   : expo.divide(refPop).multiply(100).round(),
      shortfall_pct  : ee.Number(100).subtract(
                         expo.divide(refPop).multiply(100)).round()
    }));
  });
});

var exposureFC = ee.FeatureCollection(exposureRows);

// ---- PORISHKAR TABLE (click lagbe na) ----
print('⭐ TABLE 1 — EXPOSED POPULATION by product & threshold');
print(ui.Chart.feature.byFeature(
        exposureFC, 'product',
        ['exposed_pop', 'pct_of_IMERG', 'shortfall_pct'])
      .setChartType('Table')
      .setOptions({title: EV.name + ' — exposure (all thresholds stacked)'}));

// ---- Fallback: jodi table na dekhay, ei list gulo dekhbe ----
print('  products :', exposureFC.aggregate_array('product'));
print('  threshold:', exposureFC.aggregate_array('threshold_mm'));
print('  exposed  :', exposureFC.aggregate_array('exposed_pop'));
print('  % of IMERG:', exposureFC.aggregate_array('pct_of_IMERG'));
print('  SHORTFALL %:', exposureFC.aggregate_array('shortfall_pct'));


// ====================================================================
// 5.  ⭐ MISSED  vs  FALSE ALARM   (shob product-er jonno)
// ====================================================================
// MISSED      = IMERG bole "vari bristi", product bole na
//               -> ei manush gulo warning PABE NA
// FALSE ALARM = product bole "vari bristi", IMERG bole na
//               -> othocho warning pabe

var MAIN_THRESHOLD = 200;   // ei table-er jonno ekta threshold

var refWarn = REFERENCE.gte(MAIN_THRESHOLD);

var gapRows = PRODUCTS
  .filter(function(p){ return p.name !== 'IMERG'; })
  .map(function(p) {
    var candWarn = p.img.gte(MAIN_THRESHOLD);
    var missed   = refWarn.and(candWarn.not());
    var falseAl  = refWarn.not().and(candWarn);

    return ee.Feature(null, {
      event          : EV.name,
      threshold_mm   : MAIN_THRESHOLD,
      product        : p.name,
      missed_pop     : popSum(missed).round(),
      false_alarm_pop: popSum(falseAl).round()
    });
  });

var gapFC = ee.FeatureCollection(gapRows);

print('⭐ TABLE 2 — MISSED vs FALSE ALARM  @' + MAIN_THRESHOLD + ' mm');
print(ui.Chart.feature.byFeature(
        gapFC, 'product', ['missed_pop', 'false_alarm_pop'])
      .setChartType('ColumnChart')
      .setOptions({
        title : 'People missed vs falsely warned — ' + EV.name,
        vAxis : {title: 'Population'},
        hAxis : {title: 'Product (vs IMERG reference)'},
        colors: ['#e31a1c', '#fdbf6f']
      }));

print('  products    :', gapFC.aggregate_array('product'));
print('  MISSED pop  :', gapFC.aggregate_array('missed_pop'));
print('  false alarm :', gapFC.aggregate_array('false_alarm_pop'));


// ====================================================================
// 6.  MAPS  (Slide 5-er jonno)
// ====================================================================
var visRain = {
  min: 0, max: 600,
  palette: ['#ffffff','#c6dbef','#6baed6','#2171b5','#08306b','#54278f','#a50f15']
};

PRODUCTS.forEach(function(p){
  Map.addLayer(p.img.clip(aoi), visRain, '① Rain — ' + p.name, false);
});

Map.addLayer(pop.clip(aoi),
  {min: 0, max: 50, palette: ['white','yellow','orange','red']},
  '② Population', false);

// Disagreement maps — ei gulo-i dorshok-ke bujhabe
PRODUCTS.filter(function(p){ return p.name !== 'IMERG'; })
  .forEach(function(p){
    var missed = refWarn.and(p.img.lt(MAIN_THRESHOLD));
    Map.addLayer(missed.selfMask().clip(aoi), {palette: ['#e31a1c']},
                 '③ MISSED by ' + p.name, p.name === 'CHIRPS');
  });

// Reference warning zone — tulona korar jonno
Map.addLayer(refWarn.selfMask().clip(aoi), {palette: ['#08306b']},
             '④ IMERG warning zone', false);


// ====================================================================
// 7.  EXPORT  (dorkar hole // tule dao)
// ====================================================================
// Export.table.toDrive({
//   collection: exposureFC,
//   description: 'exposure_' + EV.name,
//   folder: 'JURS_rainfall',
//   fileFormat: 'CSV',
//   selectors: ['event','threshold_mm','product','exposed_pop',
//               'pct_of_IMERG','shortfall_pct']
// });
//
// Export.table.toDrive({
//   collection: gapFC,
//   description: 'gap_' + EV.name,
//   folder: 'JURS_rainfall',
//   fileFormat: 'CSV',
//   selectors: ['event','threshold_mm','product','missed_pop','false_alarm_pop']
// });


/**********************************************************************
 *  ⚠️  NOTES — POROBE
 *  ------------------------------------------------------------------
 *  1. shortfall_pct  =  TOMAR ABSTRACT-ER SHONGKHA.
 *     Jemon CHIRPS-er shortfall 27 mane:
 *     "IMERG jader jhukite chihnito kore, tader 27% CHIRPS-e
 *      warning elakar baire theke jeto."
 *
 *  2. scale:100 + bestEffort:false  ->  gonona thik, kintu DHIR.
 *     2-5 minute lagte pare. Opekkha koro.
 *     Jodi "Computation timed out" ashe:
 *        - THRESHOLDS = [200]  (shudhu ekta) kore chalao
 *        - ba scale: 100 -> 200 koro (tarpor-o gonona kacha-kachi thik)
 *
 *  3. Jodi duita product-er shongkha HUBAHU EK ashe, mane
 *     dutoi puro AOI-jure threshold chariyeche.
 *     Tokhon threshold barao (300 ba 400).
 *
 *  4. Map-e '③ MISSED by CHIRPS' default-e ON ache — lal elaka
 *     mane sekhane manush warning pabe na. Screenshot nao.
 *
 *  5. 3 ta event-i chalate hobe:
 *     EVENT_INDEX = 0 -> Run -> screenshot
 *     EVENT_INDEX = 1 -> Run -> screenshot
 *     EVENT_INDEX = 2 -> Run -> screenshot
 **********************************************************************/
