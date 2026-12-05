// Original visual, interaction and synthesized audio direction. No remote assets.
export const giftTiers=[{id:'little',name:'Little Joy',description:'A little sparkle of affection'},{id:'sweet',name:'Sweet Memories',description:'Warm, playful scenes'},{id:'enchanted',name:'Enchanted',description:'Immersive winter magic'},{id:'signature',name:'Signature',description:'A special multi-act keepsake'}];
const rows=[
['star','little','✦','Golden wishes for a good friend','Make the star sparkle','A shower of golden wishes','#745020','#f6d18a',[72,76,79,84]],
['flake','little','❄','A delicate crystal winter wish','Let it snow','Crystal flakes drift through the air','#29476c','#c6e8ff',[79,83,86,91]],
['candy','little','♥','A cheerful little treat','Twirl the candy','A swirl of peppermint confetti','#a53b65','#ffc2da',[76,79,77,81,84]],
['house','sweet','⌂','A warm place in someone’s heart','Light the cottage','The cottage windows glow','#854332','#ffd6a1',[60,64,67,69,72]],
['bear','sweet','♥','A cozy hug from far away','Send a virtual hug','A little bear hug','#895845','#ffd1ad',[65,69,72,69,77]],
['globe','sweet','❄','A miniature snowy world to revisit','Shake the snow globe','Snow drifts around the tiny forest','#245c65','#bfe7ef',[67,71,74,79,83,86]],
['train','sweet','✧','A festive delivery of your wishes','Run the Christmas train','A train brings your holiday wishes','#9c313b','#f2c171',[60,60,67,64,67,72]],
['deer','enchanted','✦','A magical journey under the stars','Follow the starlight','A golden trail crosses the sky','#70502b','#f4db9c',[64,71,76,79,83,88]],
['aurora','enchanted','✧','A peaceful northern-light dream','Paint the sky with light','Aurora waves fill the winter sky','#39396c','#9fe8dc',[60,67,74,76,83,86,88]],
['castle','enchanted','♜','A fairy-tale winter palace','Open the castle gates','The palace lights welcome you','#4a568e','#d6e2ff',[62,69,74,77,81,86]],
['crown','signature','♛','An elegant royal Christmas tribute','Illuminate the crown','A royal constellation of jewels','#65233b','#f8d087',[60,64,67,72,76,79,84,88]],
['miracle','signature','✷','A complete Christmas Eve celebration','Light the Christmas village','The village shines with Christmas magic','#20534d','#ffe0a1',[60,67,72,76,79,84,88,91]]
];
export const giftExperience=Object.fromEntries(rows.map(([art,tier,symbol,description,action,feedback,dark,light,notes])=>[art,{tier,symbol,description,action,feedback,dark,light,notes}]));
export const experienceFor=art=>giftExperience[art]||{tier:'little',symbol:'✦',description:'A classic heartfelt wish',action:'',feedback:'',dark:'#8f263e',light:'#ffe2a1',notes:[72,76,79,84]};
export const giftReactions={heart:'❤️ Love it',sparkle:'✨ Magical',hug:'🤗 Sending a hug',thanks:'🙏 Thank you'};
