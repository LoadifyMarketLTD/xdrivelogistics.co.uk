import fs from 'node:fs';
import path from 'node:path';

const shared = fs.readFileSync(path.join(process.cwd(), 'app/components/workspace/WorkspaceNotificationInbox.tsx'), 'utf8');
const driver = fs.readFileSync(path.join(process.cwd(), 'app/driver/_components/DriverNotificationRegister.tsx'), 'utf8');
const sharedApi = fs.readFileSync(path.join(process.cwd(), 'app/api/workspace/notifications/route.ts'), 'utf8');
const driverApi = fs.readFileSync(path.join(process.cwd(), 'app/api/driver/notifications/route.ts'), 'utf8');

describe('CX-close load alert inbox parity', () => {
  for (const source of [shared, driver]) {
    it('recognises marketplace and return-journey alert record types', () => {
      expect(source).toContain("'load_alert'");
      expect(source).toContain("'marketplace_load_alert'");
      expect(source).toContain("'nearby_load_alert'");
      expect(source).toContain("'return_journey_alert'");
      expect(source).toContain("'won_load'");
      expect(source).toContain("label: 'Load Alerts'");
    });
  }

  it('exposes real notification preferences without the retired backend-parity caveat', () => {
    expect(shared).toContain('{preferencesOpen&&<NotificationPreferencesPanel/>}');
    expect(shared).toContain('onClick={()=>setPreferencesOpen(current=>!current)}');
    expect(shared).toContain("preferencesOpen?'Hide Preferences':'Preferences'");
    expect(driver).toContain('{preferencesOpen && <NotificationPreferencesPanel driverMode />}');
    expect(driver).toContain('onClick={() => setPreferencesOpen((current) => !current)}');
    expect(driver).toContain("preferencesOpen ? 'Hide Preferences' : 'Preferences'");
    expect(shared).not.toContain('separate backend parity item');
    expect(driver).not.toContain('separate backend parity item');
  });

  it('keeps recipient scoping on both inboxes', () => {
    expect(shared).toContain("fetch('/api/workspace/notifications'");
    expect(driver).toContain("fetch('/api/driver/notifications'");
    expect(shared).toContain('readRouteAuthAccessToken()');
    expect(shared).toContain('headers: { Authorization:');
    expect(driver).toContain('supabase.auth.getSession()');
    expect(driver).toContain("headers: { Authorization: 'Bearer ' + token }");
    for(const source of [shared, driver]) expect(source).toContain("cache: 'no-store'");
    expect(sharedApi).toContain(".eq('user_id', user.id)");
    expect(driverApi).toContain(".eq('user_id', driver.userId)");
  });

  it('does not touch Super Admin', () => {
    expect(shared).not.toContain('/super-admin');
    expect(driver).not.toContain('/super-admin');
  });
});
