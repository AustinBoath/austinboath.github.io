// Airline alliances. Members are the airline codes used in publishedPairs.
const alliances={
  GEO:{name:'Geolliance',logo:'',members:['AF','AX','BH','CS','EG','GO','SG','LI','LD','MT','FM','SM','SN','TU']},
  WST:{name:'WorldStar',logo:'data/images/alliances/wrorldstar.png',members:['A2','AL','CT','LZ','DD','EL','EI','ES','FH','FS','HU','IA','IC','IZ','LT','NL','NT','OT','OZ','PA','PU','SP','LY','UA']},
  OSK:{name:'OneSky',logo:'data/images/alliances/onesky.png',members:['A5','AW','CN','DA','DH','DL','FA','FR','GI','KO','LN','PV','PR','TR','UE','UR','VO','YR']},
  FCN:{name:'Four Corners',logo:'data/images/alliances/fourcorners.png',members:['AE','NH','RH','SA','YA']}
};

// Bilateral agreements outside the alliances. type: 'codeshare' or 'interline'.
const agreements=[
  // {a:'KH',b:'IZ',type:'codeshare'}
  {operator:'NS',marketer:'UE',type:'codeshare'},
  {a:'KH',b:'IZ',type:'codeshare'},
  {a:'IZ',b:'EQ',type:'codeshare'},
  {a:'PV',b:'CS',type:'interline'},
  {a:'PV',b:'LZ',type:'interline'}
];

// Lookup: airline code -> alliance id.
const allianceOf=Object.fromEntries(Object.entries(alliances).flatMap(([id,al])=>al.members.map(c=>[c,id])));

// Relationship between two airlines: 'same', 'alliance', an agreement type, or null.
function partnership(a,b){
  if(!a||!b)return null;
  if(a===b)return 'same';
  if(allianceOf[a]&&allianceOf[a]===allianceOf[b])return 'alliance';
  return agreements.find(x=>{const p=x.operator||x.a,q=x.marketer||x.b;return (p===a&&q===b)||(p===b&&q===a);})?.type||null;
}
