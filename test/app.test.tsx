import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HashRouter } from 'react-router-dom';
import App from '../src/App';
import { AuthProvider } from '../src/state/AuthContext';
import { WeekProvider } from '../src/state/WeekContext';
import { UIProvider } from '../src/state/UIContext';
import { I18nProvider, useI18n } from '../src/i18n';
import { PRACTICE_USER_ID, repository } from '../src/lib/supabase';
import { todayISO } from '../src/lib/time';

/**
 * These tests click through the app the way a person does.
 * No cloud keys exist while testing, so the app runs in practice mode and every
 * test starts from an empty store.
 */
function AppUnderTest() {
  return (
    <I18nProvider>
      <UIProvider>
        <AuthProvider>
          <HashRouter>
            <WeekProvider>
              <App />
            </WeekProvider>
          </HashRouter>
        </AuthProvider>
      </UIProvider>
    </I18nProvider>
  );
}

const text = (pattern: RegExp) => screen.queryAllByText(pattern);

afterEach(cleanup);

beforeEach(async () => {
  window.location.hash = ''; // the router keeps its place between tests otherwise
  localStorage.clear();
  await repository.deleteAccount(PRACTICE_USER_ID);
});

describe('first run', () => {
  it('shows the welcome screen with the promise and a start button', async () => {
    render(<AppUnderTest />);
    await screen.findByRole('heading', { name: /Welcome to WeekCoach/i });
    expect(text(/Plan your week, grow your discipline/i).length).toBeGreaterThan(0);
    expect(text(/Put WeekCoach on your home screen/i).length).toBeGreaterThan(0);
  });
});

describe('setup and the planner', () => {
  it('adds example duties, then builds a week that respects sleep hours', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));
    await screen.findByText(/Three short steps/i);

    // step 1 -> step 2 (duties)
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Use a student example/i }));
    await waitFor(() => expect(text(/^Classes$/).length).toBeGreaterThan(0));
    expect(text(/^Library$/).length).toBeGreaterThan(0);

    // step 2 -> step 3 (things you enjoy)
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    await screen.findByText(/Things you enjoy/i);
    fireEvent.click(screen.getByRole('button', { name: /Add something you enjoy/i }));
    fireEvent.change(screen.getByLabelText(/Name/i), { target: { value: 'Guitar' } });
    fireEvent.click(screen.getByRole('button', { name: /Save/i }));
    await waitFor(() => expect(text(/^Guitar$/).length).toBeGreaterThan(0));

    // straight to the week screen, then make the plan
    fireEvent.click(screen.getByRole('button', { name: /Skip for now/i }));
    const make = await screen.findByRole('button', { name: /Make my plan/i });
    fireEvent.click(make);

    // duty blocks are placed with the times the example uses
    await waitFor(() => expect(text(/08:00 . 13:00/).length).toBeGreaterThan(0), { timeout: 4000 });

    // no block is planned during sleep hours (23:00 -> 06:30 by default)
    expect(text(/^23:30 /).length).toBe(0);

    // the day columns are there
    expect(text(/^Monday$/).length).toBeGreaterThan(0);
    expect(text(/^Sunday$/).length).toBeGreaterThan(0);
  });

  it('offers the finished week as a downloadable timetable', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));
    await screen.findByText(/Three short steps/i);
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Use a student example/i }));
    await waitFor(() => expect(text(/^Classes$/).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Skip for now/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Make my plan/i }));
    await waitFor(() => expect(text(/08:00 . 13:00/).length).toBeGreaterThan(0), { timeout: 4000 });

    // the softcopy button appears once there is a plan to hand over
    fireEvent.click(await screen.findByRole('button', { name: /Download my timetable/i }));
    await screen.findByRole('dialog');
    expect(screen.getByRole('radio', { name: /Printable page/i })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Calendar file/i })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Spreadsheet/i })).toBeTruthy();

    // choosing a format and pressing the button hands a file to the browser
    fireEvent.click(screen.getByRole('radio', { name: /Calendar file/i }));
    let handed = '';
    const proto = HTMLAnchorElement.prototype;
    const original = proto.click;
    proto.click = function (this: HTMLAnchorElement) {
      handed = this.getAttribute('download') ?? '';
    };
    try {
      fireEvent.click(screen.getByRole('button', { name: /Download the file/i }));
    } finally {
      proto.click = original;
    }
    expect(handed).toMatch(/^weekcoach-plan-\d{4}-\d{2}-\d{2}\.ics$/);
  });

  it('keeps an empty week friendly instead of showing a broken screen', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Take me to my week/i }));
    await screen.findByText(/Your week is not planned yet/i);
    expect(text(/Make my plan/i).length).toBeGreaterThan(0);
  });
});

describe('the coach (version 2)', () => {
  it('asks how long a finished task really took and remembers the answer', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));
    await screen.findByText(/Three short steps/i);
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Use a student example/i }));
    await waitFor(() => expect(text(/^Classes$/).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Skip for now/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Make my plan/i }));
    await waitFor(() => expect(text(/08:00 . 13:00/).length).toBeGreaterThan(0), { timeout: 4000 });

    // straight to Today, where ticking happens
    const todayLink = await screen.findAllByRole('link', { name: /^Today$/i });
    fireEvent.click(todayLink[0]);
    const tick = await screen.findByRole('button', { name: /Mark as done/i });
    fireEvent.click(tick);

    // the quiet question appears; answering it is stored on the device
    await screen.findByText(/How long did it really take\?/i);
    fireEvent.click(screen.getByRole('button', { name: /As planned/i }));
    await waitFor(() =>
      expect(
        Object.keys(JSON.parse(localStorage.getItem('weekcoach.actual.practice-user') ?? '{}')),
      ).toHaveLength(1),
    );
    expect(screen.queryByText(/How long did it really take\?/i)).toBeNull();
  });

  it('can be switched off in Settings, which states that nothing is sent', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));
    const links = await screen.findAllByRole('link', { name: /^Settings$/i });
    fireEvent.click(links[0]);
    await screen.findByRole('heading', { name: /^Settings$/i });

    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThanOrEqual(2);
    expect(text(/No AI service is used and nothing is sent anywhere/i).length).toBeGreaterThan(0);

    fireEvent.click(switches[0]);
    await waitFor(() =>
      expect(JSON.parse(String(localStorage.getItem('weekcoach.coach'))).suggestions).toBe(false),
    );
  });
});

describe('the settings tab', () => {
  it('holds theme, language and the planner rules behind one button', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));

    const links = await screen.findAllByRole('link', { name: /^Settings$/i });
    fireEvent.click(links[0]);
    await screen.findByRole('heading', { name: /^Settings$/i });

    // profile, language and theme are no longer separate things in the menu
    expect(screen.queryByRole('link', { name: /^Profile$/i })).toBeNull();
    expect(screen.queryByRole('radio', { name: /^System$/i })).toBeTruthy();

    // theme: light and dark still switch, from here
    fireEvent.click(screen.getByRole('radio', { name: /^Dark$/i }));
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true));
    fireEvent.click(screen.getByRole('radio', { name: /^Light$/i }));
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false));

    // planning rules: the gap between items is a number the person can change
    const gap = await screen.findByLabelText(/Minutes of rest between items/i);
    fireEvent.change(gap, { target: { value: '30' } });
    await waitFor(() =>
      expect(JSON.parse(String(localStorage.getItem('weekcoach.rules'))).minGap).toBe(30),
    );
    expect(text(/keeps 30 minutes between items/i).length).toBeGreaterThan(0);

    // and the rules are clamped, so a typo cannot break the planner
    fireEvent.change(gap, { target: { value: '900' } });
    await waitFor(() =>
      expect(JSON.parse(String(localStorage.getItem('weekcoach.rules'))).minGap).toBe(120),
    );

    // language lives here too
    fireEvent.click(screen.getByRole('radio', { name: /Français/i }));
    await screen.findByRole('heading', { name: /^R\u00e9glages$/i });
    expect(text(/R\u00e8gles de planification/i).length).toBeGreaterThan(0);
  });

  it('still answers an old profile link', async () => {
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));
    await screen.findAllByRole('link', { name: /^Settings$/i });
    window.location.hash = '#/profile';
    await screen.findByRole('heading', { name: /^Settings$/i });
  });
});

/** dayLabel must follow the language on screen, not English. */
function LabelProbe() {
  const { dayLabel } = useI18n();
  return <p data-testid="probe">{dayLabel(todayISO())}</p>;
}

describe('french version', () => {
  it('translates relative day names too', () => {
    localStorage.setItem('weekcoach.language', 'fr');
    render(
      <I18nProvider>
        <LabelProbe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('Aujourd\u2019hui');
  });
});

describe('french version (welcome)', () => {
  it('renders the same screens with French words', async () => {
    localStorage.setItem('weekcoach.language', 'fr');
    render(<AppUnderTest />);
    await screen.findByRole('heading', { name: /Bienvenue dans WeekCoach/i });
    expect(text(/Préparer ma semaine/i).length).toBeGreaterThan(0);
  });
});
