// Group | icon | tag families. * essential, + everyday, ~ regional
window.groups = `
Food & grocery|🥬|shop:*supermarket *convenience *grocery=general +bakery greengrocer butcher seafood deli dairy cheese frozen_food beverages alcohol wine confectionery chocolate coffee tea pastry health_food organic farm wholesale;amenity:+marketplace
Dining & retail|☕|amenity:*restaurant +cafe *fast_food pub bar food_court ice_cream biergarten;shop:clothes shoes department_store mall variety_store gift florist stationery books newsagent sports outdoor toys electronics computer mobile_phone furniture kitchen carpet bed fabric music musical_instrument jewellery watches pet charity second_hand tobacco laundry dry_cleaning copyshop photo games art
Healthcare|✚|amenity:*pharmacy *doctors +clinic +dentist ~hospital veterinary nursing_home social_facility;healthcare:physiotherapist psychologist optometrist laboratory midwife rehabilitation chiropractor audiologist podiatrist;shop:optician hearing_aids medical_supply
Personal care|✂|shop:+hairdresser beauty massage tattoo cosmetics perfumery hairdresser_supply
Finance & professional|▤|amenity:+bank +atm bureau_de_change;office:accountant lawyer estate_agent insurance financial tax_advisor architect engineer consulting advertising employment_agency it notary newspaper travel_agent company coworking
Automotive & transport|🚗|amenity:*fuel charging_station car_rental car_wash car_sharing bicycle_rental taxi bus_station ferry_terminal parking;shop:car car_repair car_parts tyres motorcycle bicycle boat;railway:station halt;aeroway:terminal aerodrome
Construction & trades|⚒|shop:+hardware doityourself garden_centre paint trade lighting tiles;craft:plumber electrician carpenter builder painter roofer locksmith glaziery gardener hvac metal_construction stonemason floorer plasterer
Education & childcare|✎|amenity:*school +childcare kindergarten college ~university language_school music_school driving_school training
Recreation & sport|⚽|leisure:+park playground pitch sports_centre fitness_centre swimming_pool golf_course stadium bowling_alley marina dance water_park;amenity:cinema theatre arts_centre nightclub casino events_venue; tourism:museum gallery zoo theme_park
Accommodation & tourism|▥|tourism:hotel motel hostel guest_house apartment camp_site caravan_site information attraction resort chalet
Government & civic|⚑|amenity:+post_office +police +fire_station library community_centre townhall courthouse prison place_of_worship toilets public_bath grave_yard;office:government diplomatic ngo association
Industry & employment|⚙|industrial:factory warehouse logistics brewery sawmill port oil quarry;man_made:works;craft:brewery winery distillery printer tailor shoemaker photographer jeweller;office:logistics
Utilities & infrastructure|ϟ|amenity:recycling waste_disposal waste_transfer_station;power:plant substation;man_made:water_tower water_works wastewater_plant pumping_station
`.trim().split('\n').map((row,i)=>{
 const [title,icon,data]=row.split('|')
 const types=data.split(';').flatMap(part=>{
 const [key,values]=part.trim().split(':')
 return values.split(' ').map(value=>{
 const [id,...aliases]=value.replace(/^[*+~]/,'').split('=')
 const tags=[id,...aliases].map(v=>key+'='+v)
 if(i===2) tags.push('healthcare='+id)
 if(id==='doctors')tags.push('healthcare=doctor','healthcare=general_practice')
 if(id==='bakery')tags.push('craft=bakery')
 if(id==='school')tags.push('education=school')
 return {id,tags,i,icon,label:id.replaceAll('_',' ').replace(/^./,x=>x.toUpperCase()),priority:value.startsWith('*')?1:value.startsWith('+')?2:3,regional:value.startsWith('~')}
 })
 })
 return {title,icon,types}
})
