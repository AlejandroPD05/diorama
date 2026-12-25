import { describe, expect, it } from 'vitest'
import { isPlausible, localMinutes, mergeReadings, parseReadings, READINGS_HEADER, writeReadings } from '@/domain/readings'

const read = (text: string) => {
  const r = parseReadings(text)
  if ('problem' in r) throw new Error(r.problem)
  return r
}

describe('lecturas en CSV', () => {
  it('lo que se descarga vuelve a entrar igual', () => {
    const readings = [
      { minutes: localMinutes(2026, 5, 14, 9, 30), temperature: 21.4, humidity: 0.83, soil: null, water: null },
      { minutes: localMinutes(2026, 5, 14, 21, 0), temperature: null, humidity: null, soil: 0.52, water: 0.12 },
    ]
    const text = writeReadings(readings)
    expect(text.split('\r\n')[0]).toBe(READINGS_HEADER)
    expect(read(`\uFEFF${text}`)).toEqual({ readings, rejected: 0 })
  })

  it('entiende las hojas de cálculo españolas y los registradores en inglés', () => {
    expect(read('Fecha;Hora;Temp. interior;Humedad;Humedad del suelo\n14/05/2026;09:30;21,4;83;60').readings).toEqual([
      { minutes: localMinutes(2026, 5, 14, 9, 30), temperature: 21.4, humidity: 0.83, soil: 0.6, water: null },
    ])
    expect(read('Time,Temperature_Celsius,Relative_Humidity\n"2026-05-14 09:30:12",21.4,0.83\n2026-05-14T10:30:00,21.9,0.8').readings).toEqual([
      { minutes: localMinutes(2026, 5, 14, 9, 30), temperature: 21.4, humidity: 0.83, soil: null, water: null },
      { minutes: localMinutes(2026, 5, 14, 10, 30), temperature: 21.9, humidity: 0.8, soil: null, water: null },
    ])
  })

  it('deja fuera las filas imposibles sin perder las demás ni inventar ceros', () => {
    const { readings, rejected } = read('fecha;temperatura;humedad\n2026-02-31 10:00;20;50\n2026-02-20 25:00;20;50\n2026-02-20 10:00;999;50\n2026-02-20 10:00;abc;50\n2026-02-20 11:00;;\n2026-02-20 12:00;;50')
    expect(rejected).toBe(5)
    expect(readings).toEqual([{ minutes: localMinutes(2026, 2, 20, 12, 0), temperature: null, humidity: 0.5, soil: null, water: null }])
  })

  it('respeta las comillas, los decimales con coma y el separador coma', () => {
    const { readings, rejected } = read('"Fecha","Temperatura, aire",Humedad\n2026-05-14 09:30,"23,5",60\n2026-05-14 10:30,"24,1","61,5"')
    expect(rejected).toBe(0)
    expect(readings.map((r) => [r.temperature, r.humidity])).toEqual([[23.5, 0.6], [24.1, 0.615]])
  })

  it('distingue la mañana de la tarde y no traga un sufijo desconocido', () => {
    const at = (moment: string) => read(`fecha;temperatura\n2026-05-14 00:01;20\n${moment};20`).readings[1]?.minutes
    expect(at('14/05/2026 9:30 AM')).toBe(localMinutes(2026, 5, 14, 9, 30))
    expect(at('14/05/2026 9:30 PM')).toBe(localMinutes(2026, 5, 14, 21, 30))
    expect(at('14/05/2026 9:45 p. m.')).toBe(localMinutes(2026, 5, 14, 21, 45))
    expect(at('14/05/2026 12:10 a. m.')).toBe(localMinutes(2026, 5, 14, 0, 10))
    expect(at('14/05/2026 12:10 PM')).toBe(localMinutes(2026, 5, 14, 12, 10))
    expect(at('14/05/2026 13:10 PM')).toBeUndefined()
    expect(at('2026-05-14 09:30 algo')).toBeUndefined()
    const zoned = new Date('2026-05-14T09:30:00Z')
    const here = localMinutes(zoned.getFullYear(), zoned.getMonth() + 1, zoned.getDate(), zoned.getHours(), zoned.getMinutes())
    for (const s of ['2026-05-14T09:30:00Z', '2026-05-14T11:30:00+02:00', '2026-05-14 11:30:00+0200']) expect(at(s)).toBe(here)
  })

  it('no confunde la temperatura del suelo, del agua o de fuera con lo que se compara', () => {
    for (const header of ['Fecha;Temperatura exterior;Temperatura del suelo;Temperatura;Humedad;Humedad del suelo', 'Date;Outdoor temp;Soil Temperature;Temperature;Humidity;Soil Moisture']) {
      expect(read(`${header}\n2026-05-14 09:30;9;21;23;70;45`).readings).toEqual([{ minutes: localMinutes(2026, 5, 14, 9, 30), temperature: 23, humidity: 0.7, soil: 0.45, water: null }])
    }
  })

  it('un año mal escrito no es una lectura', () => {
    expect(isPlausible({ minutes: localMinutes(26, 5, 14, 9, 30), temperature: 20, humidity: null, soil: null, water: null })).toBe(false)
    expect(read('fecha;temperatura\n0026-05-14 09:30;20\n2026-05-14 09:30;20').rejected).toBe(1)
  })

  it('explica lo que falta', () => {
    expect(parseReadings('')).toEqual({ problem: 'empty' })
    expect(parseReadings('temperatura;humedad\n20;50')).toEqual({ problem: 'no-date' })
    expect(parseReadings('fecha;nota\n2026-01-01;hola')).toEqual({ problem: 'no-values' })
  })

  it('las lecturas del mismo minuto se completan; si se repite una magnitud, vale la última', () => {
    const at = (minutes: number, temperature: number) => ({ minutes, temperature, humidity: null, soil: null, water: null })
    expect(mergeReadings([at(10, 1), at(30, 3)], [at(20, 2), at(10, 9)])).toEqual([at(10, 9), at(20, 2), at(30, 3)])
    const none = { temperature: null, humidity: null, soil: null, water: null }
    expect(mergeReadings([{ ...none, minutes: 10, temperature: 23, humidity: 0.7 }], [{ ...none, minutes: 10, soil: 0.45 }, { ...none, minutes: 10, water: 0.05 }]))
      .toEqual([{ minutes: 10, temperature: 23, humidity: 0.7, soil: 0.45, water: 0.05 }])
  })
})
