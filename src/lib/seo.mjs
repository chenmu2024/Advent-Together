import {BRAND,SUPPORT_EMAIL} from '../../shared/site.mjs';
import {gifts,upgrades} from '../../shared/catalog.mjs';
export const isRelease=(site,flag)=>!!site&&flag==='true';
export function canonicalPath(path){const clean=path.replace(/^\/+|\/+$/g,'');return clean?'/'+clean+'/':'/'}
export function pageUrl(site,path){return new URL(canonicalPath(path),site).href}
export function titleFor(title,path){return canonicalPath(path)==='/'||title.includes(BRAND)?title:title+' | '+BRAND}
export const toolsKinds=new Set(['create','countdown','ideas','card']);
export const publicRobots='index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1';
export function schemaFor({site,path,title,description,kind}){const url=pageUrl(site,path),root=pageUrl(site,''),websiteId=root+'#website',pageId=url+'#webpage',image=new URL('/social.png',site).href,home=canonicalPath(path)==='/';
 const page={'@type':'WebPage','@id':pageId,url,name:title,description,inLanguage:'en',isPartOf:{'@id':websiteId},primaryImageOfPage:{'@type':'ImageObject',url:image,width:1200,height:630}};
 const publisherId=root+'#organization';
 const nodes=[{'@type':'Organization','@id':publisherId,name:BRAND,url:root,email:SUPPORT_EMAIL},{'@type':'WebSite','@id':websiteId,name:BRAND,url:root,inLanguage:'en',publisher:{'@id':publisherId}},page];
 if(toolsKinds.has(kind)){const appId=url+'#application';page.mainEntity={'@id':appId};nodes.push({'@type':'WebApplication','@id':appId,name:home?BRAND:title,url,description,inLanguage:'en',applicationCategory:kind==='create'?'LifestyleApplication':'UtilitiesApplication',operatingSystem:'Any',browserRequirements:'Requires a modern web browser with JavaScript for interactive features.',isAccessibleForFree:true,offers:{'@type':'Offer',price:'0',priceCurrency:'USD',description:'Core tool is free; optional one-time digital gifts and calendar upgrades are separate.'}})}
 if(kind==='gifts'||kind==='premium'){
 const items=kind==='gifts'?gifts:upgrades,listId=url+'#catalog';
 page.mainEntity={'@id':listId};nodes.push({'@type':'ItemList','@id':listId,name:title,numberOfItems:items.length,itemListElement:items.map((p,i)=>({'@type':'ListItem',position:i+1,name:p.name,url:url+'#product-'+p.sku.toLowerCase()}))});
 }
 if(!home){const crumbs=url+'#breadcrumb';page.breadcrumb={'@id':crumbs};nodes.push({'@type':'BreadcrumbList','@id':crumbs,itemListElement:[{'@type':'ListItem',position:1,name:BRAND,item:root},{'@type':'ListItem',position:2,name:title,item:url}]})}return {'@context':'https://schema.org','@graph':nodes}}
