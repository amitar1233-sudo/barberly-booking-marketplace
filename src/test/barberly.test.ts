import {describe,it,expect} from 'vitest';
import {filterBarbers} from '@/lib/barberly';
describe('Barberly preview rules',()=>{
 it('filters by a service offered by the barber',()=>{expect(filterBarbers('', 'Perm').map(b=>b.name)).toEqual(['Kai Morgan']);});
 it('searches barber names rather than separate style listings',()=>{expect(filterBarbers('Marco','All').map(b=>b.name)).toEqual(['Marco Bennett']);});
});
