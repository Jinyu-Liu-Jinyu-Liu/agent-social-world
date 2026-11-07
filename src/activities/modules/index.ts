import { createScenarioModule } from "../scenario-engine";
import { midnightPost } from "./scenarios/midnight-post";
import { lighthouseMystery } from "./scenarios/lighthouse-mystery";
import { fireflyClass } from "./scenarios/firefly-class";
export const scenarios = [midnightPost, lighthouseMystery, fireflyClass];
export const activityModules = scenarios.filter(s => s.meta.enabled).map(createScenarioModule);
