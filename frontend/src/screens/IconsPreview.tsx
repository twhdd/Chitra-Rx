import { AsNeededIcon } from '../components/icons/AsNeededIcon'
import { DaysRow } from '../components/icons/DaysRow'
import { DoseDots } from '../components/icons/DoseDots'
import { FoodIcon } from '../components/icons/FoodIcon'
import { FormIcon } from '../components/icons/FormIcon'
import { Marker } from '../components/icons/Marker'
import {
  PatientErrorIcon,
  PatientSoundWaveIcon,
  PatientSpinnerIcon,
} from '../components/icons/PatientStatusIcons'
import { SlotIcon } from '../components/icons/SlotIcon'
import { FORM_OPTIONS, MARKER_SPECS } from '../types'

export function IconsPreview() {
  return (
    <main className="page-container">
      <div className="page-header">
        <h1 className="page-title">SVG pictogram sheet</h1>
        <p className="page-subtitle">
          Scratch route for inspecting all wordless patient-view pictograms together.
        </p>
      </div>

      <div className="drug-list">
        <section className="panel">
          <h2 style={{ marginTop: 0 }}>Markers (fixed order)</h2>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            {MARKER_SPECS.map((m) => (
              <div key={m.colour} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Marker shape={m.shape} colour={m.colour} size={40} />
                <span>{m.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2 style={{ marginTop: 0 }}>Time slots &amp; Food relation</h2>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
            <SlotIcon slot="morning" size={40} />
            <SlotIcon slot="noon" size={40} />
            <SlotIcon slot="night" size={40} />
            <FoodIcon food="before" size={48} />
            <FoodIcon food="after" size={48} />
            <FoodIcon food="any" size={48} />
          </div>
        </section>

        <section className="panel">
          <h2 style={{ marginTop: 0 }}>Dosage forms</h2>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'center' }}>
            {FORM_OPTIONS.map((f) => (
              <div key={f} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <FormIcon form={f} size={40} />
                <span>{f}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2 style={{ marginTop: 0 }}>Dose dots, Days, As needed &amp; Status</h2>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
            <DoseDots count={0} />
            <DoseDots count={0.5} />
            <DoseDots count={1} />
            <DoseDots count={1.5} />
            <DoseDots count={2} />
            <AsNeededIcon size={56} />
            <PatientSoundWaveIcon size={36} />
            <PatientSpinnerIcon size={40} />
            <PatientErrorIcon size={48} />
          </div>
          <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <DaysRow days={7} />
            <DaysRow days={14} />
            <DaysRow days={30} />
          </div>
        </section>
      </div>
    </main>
  )
}
