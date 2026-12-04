import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSurface, occluded, trackMatches} from '../src/social/zone-bubbles.mjs';

test('La projection suit la rotation, le rayon et la face visible', () => {
  const S={x:100,y:80,r:40,w:4,ang:0,tilt:0,vw:[1,0,0,0,1,0,0,0,1]};
  const out=new Float64Array(3);
  assert.ok(projectSurface(S,[0,.6,.8],out));
  assert.deepEqual([...out],[100,56,0]);
  S.ang=Math.PI;
  assert.equal(projectSurface(S,[0,.6,.8],out),false);
  assert.ok(occluded(S,out,[{x:100,y:56,r:2,w:3}],true));
  assert.equal(occluded(S,out,[{x:100,y:56,r:2,w:5}],true),false);
});
test('Les clés historiques gardent séparateurs internes et bornes de troncature', () => {
  assert.ok(trackMatches('A|B|C','A|B','C'));
  const long='à'.repeat(100);
  assert.ok(trackMatches(long.slice(0,80)+'|'+long.slice(0,60),long,long));
  assert.ok(trackMatches('Titre|','Titre',null));
  assert.equal(trackMatches('Titre|A','Titre','B'),false);
});
