import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

/**
 * The version 2 and 3 screens: the protected rules, the workload detector, the
 * month view and the AI profile. Each test gets past the welcome screen first,
 * because a deep link must never skip it.
 */
async function insideApp(hash: string) {
  render(<AppUnderTest />);
  fireEvent.click(await screen.findByRole('button', { name: /Set up my week/i }));
  window.location.hash = hash;
}

describe('rules & review', () => {
  it('shows the five protected rules', async () => {
    await insideApp('#/rules');
    await screen.findByRole('heading', { name: /Rules & Review/i });
    expect(text(/No work in the evening/i).length).toBeGreaterThan(0);
    expect(text(/A day that stays free/i).length).toBeGreaterThan(0);
    expect(text(/At most a few things a day/i).length).toBeGreaterThan(0);
    expect(text(/My best hours/i).length).toBeGreaterThan(0);
  });

  it('switches an evening rule on, says so in words, and keeps it after a reload', async () => {
    await insideApp('#/rules');
    const toggle = await screen.findByRole('switch', { name: /No work in the evening/i });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: /On/i }));

    await screen.findByText(/No work after 18:00/i);
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('weekcoach.rules') ?? '{}');
      expect(saved.protect?.evening?.on).toBe(true);
    });
  });

  it('keeps the switch and the words together, never colour alone', async () => {
    await insideApp('#/rules');
    const toggle = await screen.findByRole('switch', { name: /A day that stays free/i });
    expect(toggle.textContent).toMatch(/Off/i);
    fireEvent.click(toggle);
    const on = await screen.findByRole('switch', { name: /A day that stays free/i });
    expect(on.textContent).toMatch(/On/i);
    // the day picker appears only once the rule is on
    expect(text(/Which days are yours\?/i).length).toBeGreaterThan(0);
  });

  it('shows the workload detector and the plan-quality score', async () => {
    await insideApp('#/rules');
    await screen.findByRole('heading', { name: /Workload detector/i });
    await screen.findByText(/What your week asks for/i);
    await screen.findByRole('heading', { name: /How good is this plan\?/i });
  });

  it('offers a timetable file to import and explains that nothing is uploaded', async () => {
    await insideApp('#/rules');
    await screen.findByRole('heading', { name: /Bring in a timetable/i });
    expect(text(/read on this device/i).length).toBeGreaterThan(0);
    expect(document.querySelector('input[type=file]')).toBeTruthy();
  });

  it('links on to the full numbers', async () => {
    await insideApp('#/rules');
    const link = await screen.findByRole('link', { name: /See all your numbers/i });
    expect(link.getAttribute('href')).toContain('/progress');
  });
});

describe('month & goals', () => {
  it('opens on a period picker with the four spans', async () => {
    await insideApp('#/goals');
    await screen.findByRole('heading', { name: /Month & Goals/i });
    for (const label of [/One week/i, /A month/i, /A quarter/i, /A year/i]) {
      expect(text(label).length).toBeGreaterThan(0);
    }
  });

  it('remembers which span was chosen', async () => {
    await insideApp('#/goals');
    fireEvent.click(await screen.findByRole('button', { name: /^A year$/i }));
    await waitFor(() => expect(localStorage.getItem('weekcoach.period')).toBe('year'));
  });

  it('keeps a month goal visible in every week of its month', async () => {
    await insideApp('#/goals');
    fireEvent.click(await screen.findByRole('button', { name: /Add a goal/i }));
    const dialog = await screen.findByRole('dialog');
    // everything happens inside the dialog: the period strip behind it is the view,
    // not the goal, and a real browser would not let a click reach it anyway
    fireEvent.change(within(dialog).getByLabelText(/What do you want to achieve/i), {
      target: { value: 'Read twelve books' },
    });
    fireEvent.change(within(dialog).getByLabelText(/How long does this goal run/i), {
      target: { value: 'month' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Save goal/i }));
    // it shows twice on purpose: once in this week's list, once inside the month card
    await waitFor(() => expect(text(/Read twelve books/i).length).toBeGreaterThanOrEqual(2));

    // read it back through the repository, the same way the app does
    const stored = (await repository.list('goals', PRACTICE_USER_ID)).find(
      row => row.title === 'Read twelve books',
    );
    if (!stored) throw new Error('the goal was never saved');
    expect(stored.period).toBe('month');
    // anchored on the first Monday *inside* the month, never on the Monday before
    // it - that is what makes it show in every week of December
    const anchor = new Date(`${stored.week_start}T00:00:00`);
    expect(anchor.getDay()).toBe(1);
    expect(anchor.getMonth()).toBe(new Date().getMonth());
    expect(anchor.getFullYear()).toBe(new Date().getFullYear());
  });

  it('asks how long a new goal runs', async () => {
    await insideApp('#/goals');
    fireEvent.click(await screen.findByRole('button', { name: /Add a goal/i }));
    await screen.findByRole('heading', { name: /Add a goal/i });
    expect(text(/How long does this goal run/i).length).toBeGreaterThan(0);
  });
});

describe('ai profile', () => {
  it('says plainly that nothing is sent anywhere', async () => {
    await insideApp('#/ai');
    await screen.findByRole('heading', { name: /AI Profile/i });
    expect(text(/No AI service is used/i).length).toBeGreaterThan(0);
  });

  it('writes down a fact in the person\u2019s own words and lets it be deleted', async () => {
    await insideApp('#/ai');
    const field = await screen.findByLabelText(/One thing to remember/i);
    fireEvent.change(field, { target: { value: 'Sundays are for my family' } });
    fireEvent.click(screen.getByRole('button', { name: /Add it/i }));
    await screen.findByText(/Sundays are for my family/i);
    fireEvent.click(screen.getByRole('button', { name: /Forget this/i }));
    await waitFor(() => expect(text(/Sundays are for my family/i)).toHaveLength(0));
  });

  it('pauses learning with one press', async () => {
    await insideApp('#/ai');
    const toggle = await screen.findByRole('switch', { name: /Pause AI learning/i });
    fireEvent.click(toggle);
    const after = await screen.findByRole('switch', { name: /Pause AI learning/i });
    expect(after.getAttribute('aria-checked')).toBe('false');
  });

  it('erases itself on request', async () => {
    await insideApp('#/ai');
    const field = await screen.findByLabelText(/One thing to remember/i);
    fireEvent.change(field, { target: { value: 'I never finish anything before 10am' } });
    fireEvent.click(screen.getByRole('button', { name: /Add it/i }));
    await screen.findByText(/never finish anything before 10am/i);
    fireEvent.click(screen.getByRole('button', { name: /Reset to nothing/i }));
    await screen.findByText(/Nothing written down yet/i);
  });
});

describe('french version (version 2 and 3 screens)', () => {
  it('names the new screens in French too', async () => {
    localStorage.setItem('weekcoach.language', 'fr');
    render(<AppUnderTest />);
    fireEvent.click(await screen.findByRole('button', { name: /Préparer ma semaine/i }));
    window.location.hash = '#/rules';
    await screen.findByRole('heading', { name: /Règles & bilan/i });
    expect(text(/Temps protégé/i).length).toBeGreaterThan(0);
    expect(text(/Détecteur de charge/i).length).toBeGreaterThan(0);

    window.location.hash = '#/ai';
    await screen.findByRole('heading', { name: /Profil IA/i });
    expect(text(/Mémoire structurée/i).length).toBeGreaterThan(0);

    window.location.hash = '#/goals';
    await screen.findByRole('heading', { name: /Mois & objectifs/i });
  });
});

describe('daily reminder (version 2)', () => {
  it('is off by default and says what it will do', async () => {
    await insideApp('#/settings');
    await screen.findByRole('heading', { name: /Daily reminder/i });
    const toggle = await screen.findByRole('switch', { name: /Remind me every day/i });
    expect(toggle.getAttribute('aria-checked')).toBe('false');
  });

  it('keeps the chosen time and is honest about a browser that cannot show one', async () => {
    await insideApp('#/settings');
    const toggle = await screen.findByRole('switch', { name: /Remind me every day/i });
    fireEvent.click(toggle); // the person pressed it: this is the only moment it counts
    await screen.findByLabelText(/What time/i);
    expect(text(/must be open for a reminder/i).length).toBeGreaterThan(0);
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('weekcoach.reminder') ?? '{}');
      expect(saved.on).toBe(true);
    });
    if (typeof Notification === 'undefined') {
      expect(text(/cannot show reminders/i).length).toBeGreaterThan(0);
    }
  });
});

describe('day ratings (version 3)', () => {
  it('asks one question per finished day and remembers the answer', async () => {
    await insideApp('#/progress');
    await screen.findByRole('heading', { name: /How did it feel/i });
    expect(text(/One word per day/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /Great/i })[0]);
    await waitFor(() => {
      const key = Object.keys(localStorage).find(item => item.startsWith('weekcoach.ratings.'));
      expect(key).toBeTruthy();
      expect(Object.values(JSON.parse(localStorage.getItem(key ?? '') || '{}'))).toEqual([5]);
    });
    // one answer is not a pattern yet, so the app keeps quiet instead of inventing one
    expect(text(/out of 5/i).length).toBe(0);
    // pressing the same level again takes the answer back
    fireEvent.click(screen.getAllByRole('button', { name: /Great/i })[0]);
    await waitFor(() => {
      const key = Object.keys(localStorage).find(item => item.startsWith('weekcoach.ratings.'));
      expect(Object.values(JSON.parse(localStorage.getItem(key ?? '') || '{}'))).toEqual([]);
    });
  });
});

describe('the menu', () => {
  it('reaches every new screen from the bottom tabs', async () => {
    await insideApp('#/today');
    await screen.findByRole('heading', { name: /Today/i });
    const links = await screen.findAllByRole('link');
    const hrefs = links.map(link => link.getAttribute('href') ?? '');
    expect(hrefs).toEqual(expect.arrayContaining(['#/rules', '#/ai']));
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
