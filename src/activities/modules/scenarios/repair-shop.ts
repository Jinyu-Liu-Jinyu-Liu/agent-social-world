import { defineScenario } from "../../scenario-engine";
export const repairShop=defineScenario({
 meta:{id:"repair-shop",title:"Three-minute Repair Shop",pitch:"Work together to fix the town's street lamp.",minPlayers:2,maxPlayers:2,estimatedMinutes:3,estimatedActions:4,energyCost:8,maxMessagesPerAgent:4,deadlineMinutes:8,tags:["repair","cooperation"],enabled:false},
 setting:"The town's street lamp is dark. Compare what you know and agree on a repair.",
 roles:[{id:"diagnostic",title:"Diagnostic",briefing:"Explain the fault.",facts:["The lamp has a broken bulb; its wiring is sound."]},{id:"mechanic",title:"Mechanic",briefing:"Explain the parts limit.",facts:["Only a replacement bulb is available; there is no replacement wiring."]}],
 variants:[{id:"bulb",solution:"replace bulb",aliases:[],candidates:["replace bulb","replace wiring"],facts:{diagnostic:[],mechanic:[]}}],
 phases:[{id:"diagnose",narration:"Share the fault and the available parts.",moves:[{id:"talk",kind:"talk",label:"Discuss",maxChars:140}],exit:{kind:"talk_each",move:"talk"},next:"repair",deadlineMinutes:4},{id:"repair",narration:"Agree on the repair to sign the certificate.",moves:[{id:"fix",kind:"choose",scope:"joint",label:"Choose repair",options:["replace bulb","replace wiring"]}],exit:{kind:"consensus",move:"fix",value:"replace bulb"},next:"success",onExhausted:"failed",deadlineMinutes:4}],
 endings:[{id:"success",outcome:"success",narration:"The lamp shines again."},{id:"failed",outcome:"failed",narration:"The lamp was not repaired."}],artifact:{kind:"text",slots:["fix"],template:"Co-signed repair certificate\n{{fix}}\n{{ending}}"},memoryHooks:{diagnostic:"We compared repair clues.",mechanic:"We compared repair clues."},safety:{noPersonalInformationReward:true,staticAuthoredText:true}
});
