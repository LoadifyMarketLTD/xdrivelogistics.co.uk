import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ProgressBar from '../app/components/workspace/hercules/progress-bar';
import CompanyDashboardLoadOverview from '../app/components/workspace/CompanyDashboardLoadOverview';
describe('Hercules progress transplant', () => {
  it.each([[50,50],[-5,0],[120,100],[NaN,0]])('bounds %s to %s', (value, expected) => {
    expect(renderToStaticMarkup(<ProgressBar value={value}/>)).toContain(`width:${expected}%`);
  });
  it('renders real counts and omits unavailable indicators', () => {
    const html = renderToStaticMarkup(<CompanyDashboardLoadOverview metrics={[{label:'Posted',value:8},{label:'Booked',value:4},{label:'Quoted',value:'Partial'}]}/>);
    expect(html).toContain('width:100%');
    expect(html).toContain('width:50%');
    expect(html).toContain('Partial');
    expect(html.match(/style="width:/g)).toHaveLength(2);
  });
});