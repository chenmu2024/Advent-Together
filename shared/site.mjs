export const PRIMARY_SITE='https://adventcalendarforfriends.online';
export const SUPPORT_EMAIL='contact@adventcalendarforfriends.online';
export const BRAND='Advent Calendar for Friends';
export function releaseEnvironment(env){return {...env,SITE_URL:env.SITE_URL||PRIMARY_SITE,PUBLIC_RELEASE_INDEX:env.PUBLIC_RELEASE_INDEX??(env.CF_PAGES==='1'&&env.CF_PAGES_BRANCH==='main'?'true':'false')}}
