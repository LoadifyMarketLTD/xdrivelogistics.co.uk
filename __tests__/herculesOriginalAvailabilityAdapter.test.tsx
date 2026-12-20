import { describe, expect, it, vi } from 'vitest';
vi.mock('../app/components/AuthContext',()=>({useAuth:vi.fn()}));
vi.mock('../app/components/workspace/useCompanyWorkspaceData',()=>({useCompanyWorkspaceData:vi.fn()}));
vi.mock('../lib/supabaseClient',()=>({supabase:{auth:{getSession:vi.fn()}}}));
import { isFullDayAvailable, toHerculesStatus } from '../app/components/workspace/hercules/original/adapters/availability-ops';
const rows=(id:string)=> (['AM','PM','EVENING'] as const).map(slot=>({driver_id:id,day_of_week:0,slot,available:true}));
describe('Hercules original calendar adapter',()=>{
  it('requires all three real recorded periods',()=>{
    expect(isFullDayAvailable(rows('a'),'a',0)).toBe(true);
    expect(isFullDayAvailable(rows('a').slice(0,2),'a',0)).toBe(false);
    expect(isFullDayAvailable([...rows('a').slice(0,2),{...rows('a')[2],available:false}],'a',0)).toBe(false);
    expect(isFullDayAvailable([],'a',0)).toBe(false);
  });
  it('never mixes drivers or weekdays',()=>{
    expect(isFullDayAvailable([...rows('a').slice(0,2),rows('b')[2]],'a',0)).toBe(false);
    expect(isFullDayAvailable(rows('a'),'a',1)).toBe(false);
  });
  it('preserves real availability state and refuses to invent a missing value',()=>{
    expect(toHerculesStatus('available')).toBe('available');
    expect(toHerculesStatus('busy')).toBe('on_job');
    expect(toHerculesStatus('offline')).toBe('off_duty');
    expect(toHerculesStatus(null)).toBe('unknown');
    expect(toHerculesStatus('unexpected')).toBe('unknown');
  });
});