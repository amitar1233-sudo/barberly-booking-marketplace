import {describe,it,expect} from 'vitest';
import {filterBarbers,shellCopy} from '@/lib/barberly';
describe('Barberly preview rules',()=>{
 it('filters by a service offered by the barber',()=>{expect(filterBarbers('', 'Perm').map(b=>b.name)).toEqual(['Kai Morgan']);});
 it('searches barber names rather than separate style listings',()=>{expect(filterBarbers('Marco','All').map(b=>b.name)).toEqual(['Marco Bennett']);});
 it('shows the customer milestone message',()=>{expect(shellCopy('customer').english).toBe('Barbers near you are coming soon — browse & booking arrive in the next milestone.');});
 it('shows the barber milestone message',()=>{expect(shellCopy('shop').english).toBe('Your barber dashboard is coming soon — profile, services & schedule arrive in the next milestone.');});
});
