#!/usr/bin/env tsx
/**
 * Script to generate digital twin tile grid for a city
 * 
 * Usage:
 *   npx tsx scripts/generate-city-grid.ts chandigarh
 *   npx tsx scripts/generate-city-grid.ts delhi
 */

import { h3Grid, CITY_BOUNDS } from '../lib/h3-grid';
import { tileEngine } from '../lib/tile-engine';

async function generateCityGrid(cityName: string) {
  console.log(`\n=== Generating Digital Twin Grid for ${cityName.toUpperCase()} ===\n`);
  
  const bounds = CITY_BOUNDS[cityName.toLowerCase() as keyof typeof CITY_BOUNDS];
  
  if (!bounds) {
    console.error(`Error: City '${cityName}' not found in predefined cities.`);
    console.log('\nAvailable cities:', Object.keys(CITY_BOUNDS).join(', '));
    console.log('\nYou can also provide custom bounds via API: POST /api/tiles/generate');
    process.exit(1);
  }
  
  console.log('City bounds:');
  console.log(`  North: ${bounds.north}`);
  console.log(`  South: ${bounds.south}`);
  console.log(`  East: ${bounds.east}`);
  console.log(`  West: ${bounds.west}`);
  console.log('');
  
  try {
    // Generate tiles
    console.log('Step 1/2: Generating H3 hexagonal tiles...');
    const tilesCreated = await h3Grid.generateCityGrid(cityName, bounds);
    console.log(`✓ Created ${tilesCreated} tiles\n`);
    
    // Calculate station coverage
    console.log('Step 2/2: Calculating station coverage...');
    const coverageCreated = await tileEngine.calculateStationCoverage();
    console.log(`✓ Created ${coverageCreated} coverage records\n`);
    
    console.log('=== Grid Generation Complete ===\n');
    console.log('Summary:');
    console.log(`  Tiles: ${tilesCreated}`);
    console.log(`  Coverage records: ${coverageCreated}`);
    console.log('');
    console.log('Next steps:');
    console.log('  1. Run ML predictions: npx tsx scripts/run-predictions.ts');
    console.log('  2. View tiles via API: GET /api/tiles/{tile_id}');
    console.log('  3. Test SOS assignment with tile integration');
    console.log('');
    
  } catch (error) {
    console.error('\n❌ Error during grid generation:', error);
    process.exit(1);
  }
}

// Get city name from command line arguments
const cityName = process.argv[2];

if (!cityName) {
  console.log('Usage: npx tsx scripts/generate-city-grid.ts <city_name>');
  console.log('\nAvailable cities:', Object.keys(CITY_BOUNDS).join(', '));
  console.log('\nExample: npx tsx scripts/generate-city-grid.ts chandigarh');
  process.exit(1);
}

generateCityGrid(cityName);


