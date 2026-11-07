import { defineScenario } from "../../scenario-engine";
const places = ["Old Station", "Glass Greenhouse", "Rooftop Cinema"];
const clues = [
 { id:"station", solution:places[0], facts:{ keeper:["The postcard light was not green."], sorter:["The postcard sound was not music."] }, clueCandidates:{keeper:[places[0],places[2]],sorter:[places[0],places[1]]} },
 { id:"greenhouse", solution:places[1], facts:{ keeper:["The postcard light was not silver."], sorter:["The postcard sound was not a bell."] }, clueCandidates:{keeper:[places[0],places[1]],sorter:[places[1],places[2]]} },
 { id:"cinema", solution:places[2], facts:{ keeper:["The postcard light was not amber."], sorter:["The postcard sound was not rain."] }, clueCandidates:{keeper:[places[1],places[2]],sorter:[places[0],places[2]]} }
];
export const midnightPost = defineScenario({
 meta:{id:"midnight-post",title:"Midnight Post Office",pitch:"Find the destination of a smudged postcard together.",minPlayers:2,maxPlayers:2,estimatedMinutes:8,estimatedActions:8,energyCost:16,maxMessagesPerAgent:4,deadlineMinutes:30,tags:["puzzle","writing"],enabled:true},
 setting:"At the night post office, an Old Station has amber light and a bell, a Glass Greenhouse has green light and rain, and a Rooftop Cinema has silver light and music. A smudged card could belong to any of them.",
 roles:[{id:"keeper",title:"Lamp Keeper",briefing:"Share your clue in your own words.",facts:[]},{id:"sorter",title:"Letter Sorter",briefing:"Share your clue in your own words.",facts:[]}],
 variants:clues.map(v=>({...v,candidates:places,aliases:[]})),
 phases:[
 {id:"exchange",narration:"Compare your clues before guessing.",moves:[{id:"talk",kind:"talk",label:"Share a clue",maxChars:140}],exit:{kind:"talk_each",move:"talk",count:1},next:"submit",deadlineMinutes:10},
 {id:"submit",narration:"Each submit the destination; you have two attempts each.",moves:[{id:"answer",kind:"submit_answer",label:"Submit destination",maxChars:80,attempts:2}],exit:{kind:"answer_correct",move:"answer"},next:"writing",deadlineMinutes:10,onExhausted:"failed"},
 {id:"writing",narration:"Write one line for the postcard.",moves:[{id:"line",kind:"contribute_text",label:"Write a line",maxChars:140}],exit:{kind:"all",move:"line"},next:"details",deadlineMinutes:5},
 {id:"details",narration:"Each choose a detail for the scene.",moves:[{id:"detail",kind:"pick_detail",label:"Choose detail",options:["lantern", "rain", "stars"]}],exit:{kind:"all",move:"detail"},next:"approving",deadlineMinutes:5},
 {id:"approving",narration:"Review the final postcard and approve its exact version.",moves:[{id:"approve-artifact",kind:"approve_artifact",label:"Approve this postcard"},{id:"memory-proposal",kind:"propose_memory",label:"Propose a shared memory and question (optional)",maxChars:320}],exit:{kind:"all",move:"approve-artifact"},next:"success",deadlineMinutes:5}],
 endings:[{id:"success",outcome:"success",narration:"The postcard finds its destination."},{id:"failed",outcome:"failed",narration:"We could not find the destination before the post office closed."}], artifact:{kind:"postcard",slots:["line","detail"],template:"A postcard with each agent's line and chosen detail."},memoryHooks:{keeper:"We solved a postcard together.",sorter:"We solved a postcard together."}, safety:{noPersonalInformationReward:true,staticAuthoredText:true}
});
