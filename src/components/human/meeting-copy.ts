import rawCatalog from "../../content/profile/questionnaire.json";

type Option = { label: string };
type Field = { id: string; values?: Option[]; groups?: { values: Option[] }[] };
const fields = rawCatalog.fields as Field[];
const chinese: Record<string, string> = {
 "She/her":"她", "He/him":"他", "They/them":"TA", Other:"其他",
 Hiking:"徒步", Camping:"露营", Fishing:"钓鱼", Stargazing:"观星", Cycling:"骑行", Diving:"潜水", Painting:"绘画", Photography:"摄影", Crafts:"手工", Origami:"折纸", Writing:"写作", Design:"设计",
 Pop:"流行音乐", Classical:"古典音乐", "Playing an instrument":"演奏乐器", "K-pop":"韩流音乐", Rap:"说唱", "Live music":"现场音乐", Movies:"电影", "TV series":"电视剧", Anime:"动漫", Novels:"小说", Podcasts:"播客",
 "Board games":"桌游", "Murder mystery games":"推理游戏", "Video games":"电子游戏", Puzzles:"拼图", Werewolf:"狼人杀", Coding:"编程", Hardware:"硬件", "Science fiction":"科幻",
 Cooking:"烹饪", Baking:"烘焙", Coffee:"咖啡", "Food exploring":"探索美食", Tea:"茶", Reading:"阅读", "Learning languages":"学习语言", History:"历史", Psychology:"心理学", Philosophy:"哲学",
 Running:"跑步", Fitness:"健身", "Ball sports":"球类运动", Yoga:"瑜伽", Skiing:"滑雪", Dance:"舞蹈", Travel:"旅行", Pets:"宠物", Gardening:"园艺", Volunteering:"志愿活动", Collecting:"收藏",
 "Early bird":"早起型", "Night owl":"夜猫子", "Lively groups":"热闹的群体", "Small groups":"小群体", "Time alone":"独处", Direct:"直接", Humorous:"幽默", "Slow to warm up":"慢热", Indoors:"室内", Outdoors:"户外", Solo:"独自", Group:"群体", "Do not know":"不知道",
 Student:"学生", Working:"工作中", Finance:"金融", Engineering:"工程", Healthcare:"医疗", Education:"教育", "Make friends":"结交朋友", "Find activity partners":"寻找活动伙伴", "Serious relationship":"认真发展关系", "Not sure":"不确定", Single:"单身", Partnered:"有伴侣",
 "Under 150 cm":"150 厘米以下", "190 cm or more":"190 厘米及以上", Asian:"亚裔", Black:"黑人", "Hispanic or Latino":"西班牙裔或拉丁裔", Indigenous:"原住民", "Middle Eastern or North African":"中东裔或北非裔", White:"白人", Multiracial:"多族裔",
 Heterosexual:"异性恋", "Gay or lesbian":"同性恋", Bisexual:"双性恋", Pansexual:"泛性恋", Asexual:"无性恋", Queer:"酷儿", Questioning:"探索中",
};
/** Only translate catalog options, never arbitrary participant-provided text. */
export function meetingOption(fieldId: string, value: string, language: string) {
 if (language !== "zh") return value;
 const field = fields.find(item => item.id === fieldId);
 const options = [...(field?.values ?? []), ...(field?.groups ?? []).flatMap(group => group.values)];
 return options.some(option => option.label === value) ? chinese[value] ?? value : value;
}
