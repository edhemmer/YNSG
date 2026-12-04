import test from 'node:test';
import assert from 'node:assert/strict';
import {linesFromRequest} from '../apps/web/lib/estimate-from-request.ts';
import {jobMenu} from '../apps/web/lib/job-menu.ts';
test('requested tasks become priced menu lines or items to price',()=>{
 const snow=jobMenu.find(i=>/snow/i.test(i.service))!;
 const lines=linesFromRequest([{service:snow.service,task:snow.name},{service:'Help around the home',task:'Fix the squeaky back door'},{service:'Lawn care',task:''}]);
 assert.equal(lines[0]!.menuId,snow.id);assert.ok(Number(lines[0]!.price)>0);
 assert.equal(lines[1]!.description,'Fix the squeaky back door');assert.equal(lines[1]!.price,'','owner sets the price');
});
