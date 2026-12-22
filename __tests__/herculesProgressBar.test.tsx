import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ProgressBar from '../app/components/workspace/hercules/progress-bar';
describe('Hercules progress transplant', () => {
  it.each([[50,50],[-5,0],[120,100],[NaN,0]])('bounds %s to %s', (value, expected) => {
    expect(renderToStaticMarkup(<ProgressBar value={value}/>)).toContain(`width:${expected}%`);
  });
});