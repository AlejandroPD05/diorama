import { describe, expect, it } from 'vitest'
import { localMinutes, mergeReadings, parseReadings, READINGS_HEADER, writeReadings } from '@/domain/readings'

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

  it('explica lo que falta', () => {
    expect(parseReadings('')).toEqual({ problem: 'empty' })
    expect(parseReadings('temperatura;humedad\n20;50')).toEqual({ problem: 'no-date' })
    expect(parseReadings('fecha;nota\n2026-01-01;hola')).toEqual({ problem: 'no-values' })
  })

  it('una lectura repetida sustituye a la anterior y todas quedan en orden', () => {
    const at = (minutes: number, temperature: number) => ({ minutes, temperature, humidity: null, soil: null, water: null })
    expect(mergeReadings([at(10, 1), at(30, 3)], [at(20, 2), at(10, 9)])).toEqual([at(10, 9), at(20, 2), at(30, 3)])
  })
})
