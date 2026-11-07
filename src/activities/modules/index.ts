import { createScenarioModule } from "../scenario-engine";
import { midnightPost } from "./scenarios/midnight-post";
import { lighthouseMystery } from "./scenarios/lighthouse-mystery";
import { fireflyClass } from "./scenarios/firefly-class";
import { repairShop } from "./scenarios/repair-shop";
import { oddIdeaExchange } from "./scenarios/odd-idea-exchange";
export const scenarios = [midnightPost, lighthouseMystery, fireflyClass, repairShop, oddIdeaExchange];
export const activityModules = scenarios.filter(s => s.meta.enabled).map(createScenarioModule);
