// Draw the place atlas at a deliberately small pixel resolution. Re-run with node.
import { createRequire } from 'node:module';
import { copyFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('next/package.json'))('sharp');
const dir = new URL('.', import.meta.url);
const rect=(x,y,w,h,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
const poly=(points,c)=>`<polygon points="${points}" fill="${c}"/>`;
const outline='#624735', wood='#a6724d', light='#edc995', green='#73966b', cream='#fff0ce', blue='#92bdc5';
const box=(x,y,w,h,c=wood)=>rect(x,y,w,h,outline)+rect(x+2,y+2,w-4,h-4,c)+rect(x+3,y+3,w-6,2,'#f3d39d');
const windowArt=(x,y)=>box(x,y,30,34,'#8fc5d3')+rect(x+3,y+20,24,10,green)+rect(x+14,y+2,2,30,outline)+rect(x+2,y+16,26,2,outline);
const books=(x,y)=>box(x,y,33,55,wood)+[0,1,2].map((row)=>rect(x+3,y+15+row*15,27,2,outline)+[0,1,2,3,4].map((n)=>rect(x+4+n*5,y+4+row*15,4,10,['#dca36a','#739e91','#e4c56e','#af7870','#819eb2'][n])).join('')).join('');
const table=(x,y,w=49)=>box(x,y,w,8,light)+rect(x+5,y+8,4,17,outline)+rect(x+w-9,y+8,4,17,outline);
const plant=(x,y)=>rect(x+5,y+16,14,11,'#ad7657')+rect(x+7,y+13,10,4,outline)+rect(x+10,y+1,3,15,green)+rect(x+2,y+4,10,7,green)+rect(x+12,y,10,9,'#91ad76');
const poster=(x,y,c)=>box(x,y,25,22,cream)+rect(x+4,y+4,17,12,c)+rect(x+7,y+8,4,4,'#f9d982');
const chair=(x,y,c='#c67e69')=>box(x,y,22,23,c)+rect(x+2,y+20,3,9,outline)+rect(x+17,y+20,3,9,outline);
const rug=(x,y,c='#a9b9b1')=>rect(x,y,70,17,outline)+rect(x+2,y+2,66,13,c)+rect(x+6,y+5,58,7,cream);
const room=(content,wall='#e7c9aa')=>rect(0,0,192,101,wall)+rect(0,96,192,4,outline)+rect(0,100,192,28,'#c18b63')+[104,114,124].map(y=>rect(0,y,192,1,'#ad7857')).join('')+windowArt(8,13)+content;
const sky=(night)=>rect(0,0,192,78,night?'#485f7a':'#a5ced2')+(night?[[20,12],[48,20],[82,9],[116,19],[151,9],[174,24]].map(([x,y])=>rect(x,y,2,2,cream)).join(''):rect(145,10,13,13,'#f6db8c'));
const tree=(x,y)=>rect(x+12,y+24,7,28,outline)+rect(x+2,y+10,28,24,'#708f69')+rect(x+7,y+4,19,12,'#8ca97a')+rect(x,y+20,34,10,'#648663');
const outside=(content,night)=>sky(night)+poly('0,68 30,44 54,65 84,40 120,68 154,46 192,67 192,95 0,95',night?'#687b7a':'#a5b89b')+rect(0,76,192,52,night?'#647b62':'#a6bd84')+poly('0,117 36,95 119,95 192,117 192,128 0,128',night?'#9e927f':'#dfcb9d')+content;
const cabinet=(x,y,c)=>box(x,y,27,50,c)+rect(x+4,y+5,19,18,'#688a92')+rect(x+7,y+9,12,10,'#cbd5af')+rect(x+8,y+29,4,4,'#e8c276')+rect(x+15,y+29,4,4,'#c66c63');
const scenes={
 school:()=>room(poster(58,12,'#7c9a83')+box(67,32,68,28,'#628477')+rect(76,40,47,2,cream)+table(55,76,35)+table(110,76,35)+plant(158,54)),
 arcade:()=>room(cabinet(51,30,'#bd7770')+cabinet(83,26,'#719996')+cabinet(115,30,'#b69268')+poster(151,12,'#a8799c')+rug(67,91,'#a783a4'),'#c6b6bc'),
 library_corner:()=>room(books(46,30)+books(145,30)+chair(90,58,'#91a47a')+table(90,87,33)+plant(16,67)),
 workshop:()=>room(box(49,15,73,30,'#a97f5a')+rect(57,23,9,4,cream)+rect(76,21,4,15,cream)+rect(98,23,12,3,cream)+table(55,66,85)+box(139,52,32,37,'#8c9d83')+plant(15,67)),
 post_office:()=>room(box(48,16,92,43,'#c79468')+[0,1,2,3].map(i=>box(53+i*21,22,19,14,'#e8cca4')).join('')+box(50,72,90,15,'#bd8863')+rect(77,63,20,11,cream)+poster(151,18,'#dca883')),
 cinema:()=>room(box(47,11,99,51,'#564f5d')+rect(53,17,87,39,'#8eb2bd')+poly('53,55 84,26 110,48 127,32 140,48 140,56','#cdd5bd')+chair(57,72)+chair(85,72)+chair(113,72)+chair(141,72),'#a59498'),
 story_corner:()=>room(books(48,30)+rug(75,91,'#cba790')+chair(92,60,'#c98c7b')+box(138,66,30,23,light)+rect(143,61,19,6,cream)+plant(16,67)),
 museum:()=>room(poster(48,18,'#a8b5a1')+poster(82,18,'#bd9887')+poster(116,18,'#93abb6')+box(58,72,30,18,cream)+box(109,72,30,18,cream)+rect(70,54,7,18,'#799b91')+rect(120,57,9,15,'#bb8f73')+plant(155,65)),
 little_shop:()=>room(books(48,30)+box(94,30,62,32,'#a97b59')+[0,1,2].map(i=>rect(101+i*16,38,11,12,['#d7ad86','#e5c681','#a4baa0'][i])).join('')+box(93,74,67,15,'#c4966f')+plant(16,67)),
 bathroom:()=>room(box(84,14,42,30,'#9ec4c6')+rect(88,18,34,22,'#c4d9d1')+box(70,65,64,25,'#d0b193')+rect(75,59,54,6,cream)+box(142,66,30,26,'#e4d8c3')+rect(145,68,24,12,'#afd0cf')+box(14,61,29,30,'#a98c72')) ,
 dressing_room:()=>room(box(45,24,45,63,'#b88465')+rect(51,31,33,45,'#9ec4c6')+box(111,23,53,64,'#c39a72')+rect(117,34,41,3,outline)+[0,1,2].map(i=>rect(120+i*12,38,8,19,['#d79787','#adc2a2','#ddc18e'][i])).join('')+rug(63,96,'#c8a9a4')),
 willow_lake:n=>outside(poly('0,74 150,74 192,96 192,103 0,103',n?'#6f99a1':'#8fbdc2')+rect(14,84,89,2,'#d0dfc6')+rect(105,94,49,2,'#d0dfc6')+tree(153,31)+box(65,85,31,5,'#a87956'),n),
 star_hill:n=>outside(poly('0,105 75,63 192,84 192,128 0,128',n?'#798a70':'#b7c996')+rect(91,54,5,40,outline)+poly('78,57 106,41 111,47 83,63',outline)+poly('81,56 105,44 108,47 83,59','#b4a78b')+rect(71,91,44,4,light),n),
 seed_garden:n=>outside(tree(149,30)+[0,1,2].map(i=>box(18+i*42,77,35,17,'#957454')+[0,1,2].map(j=>rect(23+i*42+j*10,70,5,10,green)+rect(21+i*42+j*10,68,9,4,'#d9b776')).join('')).join(''),n),
 mountain_trail:n=>outside(poly('0,74 52,21 89,70 132,14 192,73 192,90 0,90',n?'#76878a':'#9fae9d')+poly('38,36 52,21 65,38 55,34 50,38','#efe8cf')+poly('118,31 132,14 147,33 136,28 130,32','#efe8cf')+tree(8,40)+box(143,75,18,11,light),n),
 night_sky_walk:n=>outside(tree(13,34)+tree(148,33)+box(86,69,6,30,outline)+rect(82,63,14,10,'#edd699')+rect(85,65,8,6,'#fff2bf'),n),
 station_post:()=>room(box(48,17,95,40,'#b78863')+[0,1,2,3].map(i=>box(53+i*21,22,19,14,'#e8cca4')).join('')+table(65,75,65)+rect(85,67,23,10,cream)),
 station_class:()=>room(box(55,15,92,33,'#628477')+rect(66,27,65,2,cream)+table(48,75,38)+table(105,75,38)),
 station_games:()=>room(cabinet(46,28,'#b98671')+table(82,70,58)+rect(93,63,25,8,'#dfc391')+[0,1,2,3].map(i=>rect(95+i*6,65,3,3,i%2?outline:cream)).join('')),
 station_quiet:()=>room(books(47,30)+chair(92,59,'#91a47a')+rug(72,91,'#cbb49b')+plant(150,64)),
};
const outdoor=new Set(['willow_lake','star_hill','seed_garden','mountain_trail','night_sky_walk']);
const svg=(body)=>`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="128" viewBox="0 0 192 128" shape-rendering="crispEdges">${body}</svg>`;
for(const [name,draw] of Object.entries(scenes)) for(const mode of outdoor.has(name) || name === 'bathroom'?['day','night']:['day']) {
 if (name === 'library_corner') { await copyFile(new URL('../penny-demo/assets/library-day.webp',dir),new URL('library_corner-day.webp',dir)); continue; }
 const body=draw(mode==='night') + (name === 'bathroom' && mode === 'night' ? '<rect width="192" height="128" fill="#384961" opacity=".35"/>' : '');
 await sharp(Buffer.from(svg(body))).webp({lossless:true,effort:6}).toFile(new URL(`${name}-${mode}.webp`,dir).pathname);
}
const entries=[['Living room day','../penny-demo/assets/sofa-v3-day.webp'],['Living room night','../penny-demo/assets/sofa-v3-night.webp'],['Kitchen day','../penny-demo/assets/kitchen-v3-day.webp'],['Kitchen night','../penny-demo/assets/kitchen-v3-night.webp'],['Bathroom day','bathroom-day.webp'],['Bathroom night','bathroom-night.webp'],['Plaza day','../penny-demo/assets/plaza-day.webp'],['Plaza night','../penny-demo/assets/plaza-night.webp'],...Object.keys(scenes).filter(name => name !== 'bathroom').flatMap(name=>(outdoor.has(name)?['day','night']:['day']).map(mode=>[`${name.replaceAll('_',' ')} ${mode}`,`${name}-${mode}.webp`]))];
const cellW=240,cellH=180,cols=4; const layers=[];
for(let i=0;i<entries.length;i++){const [label,path]=entries[i]; const x=i%cols*cellW,y=Math.floor(i/cols)*cellH; layers.push({input:await sharp(new URL(path,dir).pathname).resize(224,149,{fit:'fill',kernel:'nearest'}).png().toBuffer(),left:x+8,top:y+4}); layers.push({input:Buffer.from(`<svg width="224" height="23"><text x="2" y="17" font-family="sans-serif" font-size="14" fill="#604331">${label}</text></svg>`),left:x+8,top:y+154});}
await sharp({create:{width:cellW*cols,height:cellH*Math.ceil(entries.length/cols),channels:4,background:'#fff6e5'}}).composite(layers).png().toFile(new URL('contact-sheet.png',dir).pathname);
console.log(`Generated ${entries.length} contact sheet entries, ${Object.keys(scenes).length} scenes`);
