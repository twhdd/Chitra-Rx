// Internal tool for checking the icons and chimes by eye and ear. Not a patient screen, so labels are allowed.
import type { ReactNode } from 'react';
import { AsNeededIcon } from '../components/icons/AsNeededIcon';
import { DaysRow } from '../components/icons/DaysRow';
import { DoseDots } from '../components/icons/DoseDots';
import { FoodIcon } from '../components/icons/FoodIcon';
import { FormIcon } from '../components/icons/FormIcon';
import { Marker } from '../components/icons/Marker';
import { SlotIcon } from '../components/icons/SlotIcon';
import { playMorning, playNight, playNoon, stopChime } from '../sounds';

const MARKERS = [
  ['circle', 'blue'],
  ['square', 'orange'],
  ['triangle', 'black'],
  ['star', 'yellow'],
  ['diamond', 'pink'],
] as const;
const SLOTS = ['morning', 'noon', 'night'] as const;
const FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'other'] as const;
const FOODS = ['before', 'after', 'any'] as const;
const DOSES = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
const DAYS = [null, 1, 7, 14, 15, 30];
const CHIMES = [
  ['Play morning', playMorning],
  ['Play noon', playNoon],
  ['Play night', playNight],
  ['Stop', stopChime],
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 24 }}>
      <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>{title}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{children}</div>
    </section>
  );
}

/** One variant, at the patient-facing size and the small comparison size. */
function Item({ label, big, small }: { label: string; big: ReactNode; small: ReactNode }) {
  return (
    <figure
      style={{ margin: 0, padding: 12, minWidth: 72, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}
    >
      <div style={{ minHeight: 48, display: 'flex', alignItems: 'center' }}>{big}</div>
      <div style={{ minHeight: 24, display: 'flex', alignItems: 'center' }}>{small}</div>
      <figcaption style={{ fontSize: 12 }}>{label}</figcaption>
    </figure>
  );
}

export function IconGallery() {
  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 16, background: 'var(--patient-page-bg)', color: 'var(--patient-ink)', fontFamily: 'var(--font-sans)' }}>
      <h1 style={{ fontSize: 20, marginTop: 0 }}>Icon gallery (48 px and 24 px)</h1>

      <Section title="Chimes">
        {CHIMES.map(([label, action]) => (
          <button key={label} type="button" onClick={() => void action()} style={{ minHeight: 48, padding: '0 16px', fontSize: 16 }}>
            {label}
          </button>
        ))}
      </Section>

      <Section title="Marker">
        {MARKERS.map(([shape, colour]) => (
          <Item key={shape} label={`${colour} ${shape}`} big={<Marker shape={shape} colour={colour} />} small={<Marker shape={shape} colour={colour} size={24} />} />
        ))}
      </Section>

      <Section title="SlotIcon">
        {SLOTS.map((slot) => (
          <Item key={slot} label={slot} big={<SlotIcon slot={slot} />} small={<SlotIcon slot={slot} size={24} />} />
        ))}
      </Section>

      <Section title="FormIcon">
        {FORMS.map((form) => (
          <Item key={form} label={form} big={<FormIcon form={form} />} small={<FormIcon form={form} size={24} />} />
        ))}
      </Section>

      <Section title="FoodIcon">
        {FOODS.map((food) => (
          <Item key={food} label={food} big={<FoodIcon food={food} />} small={<FoodIcon food={food} size={24} />} />
        ))}
      </Section>

      <Section title="DoseDots (0 draws nothing)">
        {DOSES.map((dose) => (
          <Item key={dose} label={String(dose)} big={<DoseDots dose={dose} />} small={<DoseDots dose={dose} size={24} />} />
        ))}
      </Section>

      {/* DaysRow sizes by width: 216 and 108 make it 48 and 24 high. */}
      <Section title="DaysRow (null draws nothing)">
        {DAYS.map((days) => (
          <Item key={String(days)} label={`${days} days`} big={<DaysRow days={days} />} small={<DaysRow days={days} size={108} />} />
        ))}
      </Section>

      <Section title="AsNeededIcon">
        <Item label="as needed" big={<AsNeededIcon />} small={<AsNeededIcon size={24} />} />
      </Section>
    </main>
  );
}
