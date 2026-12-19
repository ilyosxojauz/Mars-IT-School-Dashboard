import type { AlgoValue } from './algo-catalog.ts';

type Sample={args:AlgoValue[];expected:AlgoValue};
const caseOf=(expected:AlgoValue,...args:AlgoValue[]):Sample=>({expected,args});
export const hiddenAlgoTests:Record<string,Sample[]> = {
  'sensor-count':[caseOf(1,[-5,-3,0],0),caseOf(3,[7,7,7],7),caseOf(0,[10],11)],
  'air-filter':[caseOf([0,0,0],[-9,0,5],0),caseOf([91,3,0,0],[91,3,-1,0],100),caseOf([12,12],[12,15],12)],
  'display-beats':[caseOf(0,0,1),caseOf(20,100,5),caseOf(9,99,11)],
  'cargo-pairs':[caseOf(0,[],6),caseOf(6,[0,0,0,0],0),caseOf(2,[1,2,4,6,8],10)],
  'first-orbit':[caseOf(0,[-5,-5,3,6],-5),caseOf(-1,[],0),caseOf(4,[1,2,3,4,9],9)],
  'shared-cycle':[caseOf(9,9,9),caseOf(7,21,7),caseOf(12,144,60)],
  'gate-permit':[caseOf(false,false,false,0),caseOf(false,true,true,41),caseOf(true,true,false,39)],
  'balanced-berth':[caseOf(true,0,0,0),caseOf(false,8,0,7),caseOf(true,111,100,11)],
  'adjacent-energy':[caseOf(0,[]),caseOf(2000,[-1000,1000]),caseOf(5,[2,7,3,3])],
  'zero-reports':[caseOf([],[]),caseOf([1,2,0,0],[0,1,2,0]),caseOf([2,1,3],[2,1,3])],
  'tiles-needed':[caseOf(0,0,10),caseOf(1,1,10),caseOf(33334,100000,3)],
  'sum-digits':[caseOf(1,1000000),caseOf(81,999999999),caseOf(7,7)],
  'delivery-margin':[caseOf(0,[],3000),caseOf(250,[100,50,100],0),caseOf(-15,[5,10,0],10)],
  'stock-order':[caseOf(0,[],[]),caseOf(15,[0,0,0],[5,6,4]),caseOf(3,[5,1,8,0],[2,4,8,0])],
};
