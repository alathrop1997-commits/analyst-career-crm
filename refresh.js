import OpenAI from 'openai';
import { get, put } from '@vercel/blob';
import fs from 'node:fs/promises';
import path from 'node:path';

const BLOB_PATH = 'analyst-career-crm/directory.json';
const SECTORS = [
  'Energy & Utilities', 'Technology & SaaS', 'Healthcare & Health Tech',
  'Financial Services & FinTech', 'Logistics, Supply Chain & E-commerce',
  'Manufacturing & Industrial', 'Construction, Engineering & Field Services',
  'Data Centers & Facilities', 'Consulting & Professional Services',
  'Telecommunications', 'Insurance', 'Public Sector & Education'
];

const schema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    contacts: {
      type: 'array', maxItems: 10,
      items: {
        type: 'object', additionalProperties: false,
        properties: {
          name:{type:'string'}, company:{type:'string'}, title:{type:'string'},
          contactType:{type:'string'}, country:{type:'string',enum:['United States','Canada']},
          location:{type:'string'}, sector:{type:'string'}, specialty:{type:'string'},
          email:{type:'string'}, phone:{type:'string'}, linkedin:{type:'string'},
          sourceUrl:{type:'string'}, priority:{type:'string',enum:['High','Medium']}
        },
        required:['name','company','title','contactType','country','location','sector','specialty','email','phone','linkedin','sourceUrl','priority']
      }
    },
    companies: {
      type:'array', maxItems:5,
      items:{type:'object',additionalProperties:false,properties:{
        name:{type:'string'}, country:{type:'string',enum:['United States','Canada']}, sector:{type:'string'},
        roleFamilies:{type:'string'}, careerUrl:{type:'string'}, sourceUrl:{type:'string'},
        whyTarget:{type:'string'}, priority:{type:'string',enum:['High','Medium']}
      },required:['name','country','sector','roleFamilies','careerUrl','sourceUrl','whyTarget','priority']}
    },
    agencies: {
      type:'array', maxItems:3,
      items:{type:'object',additionalProperties:false,properties:{
        name:{type:'string'}, market:{type:'string'}, specialty:{type:'string'}, website:{type:'string'},
        jobUrl:{type:'string'}, sourceUrl:{type:'string'}, priority:{type:'string',enum:['High','Medium']}
      },required:['name','market','specialty','website','jobUrl','sourceUrl','priority']}
    }
  },
  required:['contacts','companies','agencies']
};

const clean = v => String(v ?? '').trim();
const norm = v => clean(v).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const validUrl = v => /^https?:\/\//i.test(clean(v));
const id = prefix => prefix + '_' + crypto.randomUUID().replaceAll('-','').slice(0,12);

async function bundledStarter(){
  return JSON.parse(await fs.readFile(path.join(process.cwd(),'public','starter-data.json'),'utf8'));
}

async function loadDirectory(){
  try {
    const result = await get(BLOB_PATH,{access:'public',useCache:false});
    if(result?.statusCode===200 && result.stream){
      return JSON.parse(await new Response(result.stream).text());
    }
  } catch {}
  return bundledStarter();
}

function sectorSlice(cursor){
  const picked=[];
  for(let i=0;i<3;i++) picked.push(SECTORS[(cursor+i)%SECTORS.length]);
  return picked;
}

export default async function handler(req,res){
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ok:false,error:'OPENAI_API_KEY is not configured.'});
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ok:false,error:'Unauthorized'});
  }

  const db=await loadDirectory();
  const today=new Date().toISOString().slice(0,10);
  const cursor=Number(db.meta?.sectorCursor||0)%SECTORS.length;
  const activeSectors=sectorSlice(cursor);

  const existingContacts=(db.contacts||[]).map(x=>`${x.name} | ${x.company}`).join('\n');
  const existingCompanies=(db.companies||[]).map(x=>x.name).join('\n');
  const existingAgencies=(db.agencies||[]).map(x=>x.name).join('\n');

  const prompt=`Research NEW public professional and employer references for a shared career CRM used by Data Analysts, Business Analysts, BI/reporting analysts, operations analysts, data governance analysts, PMO/project analysts and process-improvement analysts in the United States and Canada.

SECTORS FOR THIS RUN:\n${activeSectors.join('\n')}

Find up to 10 public professional contacts, up to 5 analyst-friendly employers, and up to 3 recruiting/staffing firms. Favor useful networking paths: recruiters, talent acquisition professionals, hiring leaders, data/analytics leaders, business/operations leaders, and specialist recruiting firms. Employer contacts should have a credible connection to hiring or leading analyst/analytics work.

STRICT RULES:
- Use current public web sources and verify every person’s current company/title.
- Work/professional information only. Never infer or guess an email address or phone number; use an empty string unless explicitly public.
- Every record must have a sourceUrl that directly supports the record.
- Prefer official company/team/recruiting pages and current professional profiles.
- United States or Canada only.
- Do not return anyone already present in the lists below.
- Do not include generic job-board pages as a person source.
- Keep whyTarget factual and short.
- Return only records that are useful for analyst careers and have High or Medium confidence.

EXISTING CONTACTS (name | company):\n${existingContacts}

EXISTING COMPANIES:\n${existingCompanies}

EXISTING RECRUITING FIRMS:\n${existingAgencies}`;

  const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});
  const response=await client.responses.create({
    model:process.env.OPENAI_REFRESH_MODEL || 'gpt-5.6-luna',
    reasoning:{effort:'low'},
    tools:[{type:'web_search',search_context_size:'medium'}],
    input:[
      {role:'system',content:'You maintain a clean, source-grounded professional career directory. Never invent contact details. Follow the JSON schema exactly.'},
      {role:'user',content:prompt}
    ],
    text:{format:{type:'json_schema',name:'career_crm_refresh',strict:true,schema}}
  });

  const found=JSON.parse(response.output_text);
  const contactKeys=new Set((db.contacts||[]).map(x=>`${norm(x.name)}|${norm(x.company)}`));
  const emailKeys=new Set((db.contacts||[]).map(x=>norm(x.email)).filter(Boolean));
  const companyKeys=new Set((db.companies||[]).map(x=>norm(x.name)));
  const agencyKeys=new Set((db.agencies||[]).map(x=>norm(x.name)));

  const added={contacts:[],companies:[],agencies:[]};
  for(const x of found.contacts||[]){
    const key=`${norm(x.name)}|${norm(x.company)}`;
    if(!clean(x.name)||!clean(x.company)||contactKeys.has(key)||!validUrl(x.sourceUrl)) continue;
    if(clean(x.email)&&emailKeys.has(norm(x.email))) continue;
    contactKeys.add(key); if(clean(x.email)) emailKeys.add(norm(x.email));
    added.contacts.push({
      id:id('c'), name:clean(x.name), company:clean(x.company), title:clean(x.title), contactType:clean(x.contactType)||'Professional Contact',
      country:x.country, location:clean(x.location), sector:clean(x.sector), specialty:clean(x.specialty),
      email:clean(x.email), phone:clean(x.phone), linkedin:validUrl(x.linkedin)?clean(x.linkedin):'',
      suggestedPriority:x.priority, status:'Not Contacted', lastContact:'', nextFollowUp:'',
      sourceLabel:'Automated Public Research', sourceUrl:clean(x.sourceUrl), verificationStatus:'Web-verified on audit date', auditDate:today
    });
  }
  for(const x of found.companies||[]){
    const key=norm(x.name); if(!key||companyKeys.has(key)||!validUrl(x.sourceUrl)) continue; companyKeys.add(key);
    added.companies.push({id:id('co'),name:clean(x.name),country:x.country,sector:clean(x.sector),roleFamilies:clean(x.roleFamilies),careerUrl:validUrl(x.careerUrl)?clean(x.careerUrl):clean(x.sourceUrl),whyTarget:clean(x.whyTarget),priority:x.priority,sourceLabel:'Automated Public Research',sourceUrl:clean(x.sourceUrl),auditDate:today,status:'Target'});
  }
  for(const x of found.agencies||[]){
    const key=norm(x.name); if(!key||agencyKeys.has(key)||!validUrl(x.sourceUrl)) continue; agencyKeys.add(key);
    added.agencies.push({id:id('a'),name:clean(x.name),market:clean(x.market),specialty:clean(x.specialty),website:validUrl(x.website)?clean(x.website):clean(x.sourceUrl),jobUrl:validUrl(x.jobUrl)?clean(x.jobUrl):'',recruiters:0,suggestedPriority:x.priority,sourceLabel:'Automated Public Research',sourceUrl:clean(x.sourceUrl),auditDate:today});
  }

  db.contacts=[...(db.contacts||[]),...added.contacts];
  db.companies=[...(db.companies||[]),...added.companies];
  db.agencies=[...(db.agencies||[]),...added.agencies];
  db.meta={...(db.meta||{}),asOf:today,lastRefresh:today,lastRefreshCounts:{contacts:added.contacts.length,companies:added.companies.length,agencies:added.agencies.length},lastRefreshSectors:activeSectors,sectorCursor:(cursor+3)%SECTORS.length};

  try {
    await put(BLOB_PATH,JSON.stringify(db),{access:'public',allowOverwrite:true,contentType:'application/json',cacheControlMaxAge:60});
  } catch(err) {
    return res.status(503).json({ok:false,error:'Research completed but Vercel Blob is not connected, so the refresh could not be saved.',previewCounts:{contacts:added.contacts.length,companies:added.companies.length,agencies:added.agencies.length},sectors:activeSectors});
  }

  return res.status(200).json({ok:true,auditDate:today,sectors:activeSectors,added:{contacts:added.contacts.length,companies:added.companies.length,agencies:added.agencies.length},totals:{contacts:db.contacts.length,companies:db.companies.length,agencies:db.agencies.length}});
}
