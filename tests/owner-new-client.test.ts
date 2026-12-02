import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ownerRequestProblems,ownerRequestDescription} from '../apps/web/lib/owner-new-client.ts';
import {ownerRequestInput} from '../apps/web/lib/owner-work-contract.ts';

const full={name:'Pat Sample',phone:'815-555-0100',email:'',street:'1 Test St',city:'DeKalb',state:'IL',postalCode:'60115',serviceId:'x'};

test('new client needs name, contact, full address and service, and names anything missing on screen',()=>{
 assert.deepEqual(ownerRequestProblems(full),{},'notes are not required');
 assert.deepEqual(Object.keys(ownerRequestProblems({state:'IL'})).sort(),['city','name','phone','postalCode','serviceId','street']);
 assert.deepEqual(ownerRequestProblems({...full,phone:'',email:'pat@example.com'}),{},'email alone is enough contact info');
 assert.ok(ownerRequestProblems({...full,phone:'',email:''}).phone,'a phone or email is required');
 assert.ok(ownerRequestProblems({...full,postalCode:'601'}).postalCode);
 const file=readFileSync(new URL('../apps/web/app/owner-work-entry.tsx',import.meta.url),'utf8'),source=file.slice(file.indexOf('export function OwnerRequestEntry('));
 assert.match(source,/<form className="card" noValidate/,'browser validation cannot silently block the save');
 assert.doesNotMatch(source,/name="description"[^>]*required/,'the notes box is never required');
});

test('a blank or short note still saves a valid request',()=>{
 for(const note of ['','snow','  ']){
  const description=ownerRequestDescription(note,'Snow clearing');
  assert.ok(description.length>=10,description);
  assert.ok(ownerRequestInput.safeParse({...full,serviceId:crypto.randomUUID(),description}).success);
 }
 assert.equal(ownerRequestDescription('','Snow clearing'),'Snow clearing estimate requested');
 assert.equal(ownerRequestDescription('Driveway and front walk','Snow clearing'),'Driveway and front walk');
});
