import type { App } from '../app.ts';
import { ACTIVE_DRILL_IDS, type StateShifterDrillId } from '../core.ts';
import type { DrillScreen } from './drillBase.ts';
import { BabbleBurstDrill } from './babbleBurst.ts';
import { IgnitionDrill } from './ignition.ts';
import { ImpromptuBriefDrill } from './impromptuBrief.ts';
import { QuickConnectionsDrill } from './quickConnections.ts';
import { PacedReadingDrill } from './reading.ts';
import { ReadRetellDrill } from './readRetell.ts';
import { RunningCountDrill } from './runningCount.ts';
import { SpatialGridDrill } from './spatialGrid.ts';
import { VelocityRushDrill } from './velocityRush.ts';

const FACTORIES: Record<StateShifterDrillId, new (app: App, now: number) => DrillScreen> = {
  'read-retell': ReadRetellDrill,
  'impromptu-brief': ImpromptuBriefDrill,
  'velocity-rush': VelocityRushDrill,
  'quick-connections': QuickConnectionsDrill,
  'babble-burst': BabbleBurstDrill,
  'spatial-grid': SpatialGridDrill,
  ignition: IgnitionDrill,
  reading: PacedReadingDrill,
  'running-count': RunningCountDrill,
};

export const TERMINAL_DRILLS = ACTIVE_DRILL_IDS;

export function createDrillScreen(app: App, drillId: StateShifterDrillId, now: number): DrillScreen {
  return new FACTORIES[drillId](app, now);
}
