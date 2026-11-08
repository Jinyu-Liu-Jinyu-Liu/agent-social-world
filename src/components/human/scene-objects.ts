import type { HomeRoom as Room } from "./world-scene";
export type ObjectName = "closet" | "desk" | "mailbox" | "board" | "bookshelf" | "music" | "sofa" | "window" | "fridge" | "stove" | "table" | "tub" | "mirror" | "shelf";
// Hit areas follow the furniture in Penny's scene art.
export const sceneObjects: Record<Room, {id:ObjectName; label:string; x:number; y:number; w:number; h:number}[]> = {
 living_room: [{id:"desk",label:"Home journal",x:38,y:49,w:24,h:13},{id:"mailbox",label:"Mailbox",x:10,y:25,w:7,h:15},{id:"board",label:"Postcard board",x:44,y:10,w:14,h:19},{id:"closet",label:"Wardrobe",x:67.955801,y:6.906077,w:19.889503,h:44.198895},{id:"music",label:"Music player",x:90.14733,y:18.78453,w:8.01105,h:32.596685},{id:"sofa",label:"Sofa",x:32,y:29,w:35,h:21},{id:"window",label:"Window and sky",x:16,y:6,w:14,h:34}],
 kitchen: [{id:"fridge",label:"Fridge",x:4,y:35,w:25,h:12},{id:"stove",label:"Stove",x:48,y:64,w:13,h:8},{id:"table",label:"Kitchen table",x:30,y:75,w:47,h:11}],
 bathroom: [{id:"tub",label:"Bathtub",x:73,y:52,w:12,h:21},{id:"mirror",label:"Mirror",x:45,y:11,w:20,h:23},{id:"shelf",label:"Bathroom shelf",x:35,y:49,w:35,h:26}]
};
