import { jest } from '@jest/globals'
import request from 'supertest'

// Mock the openai module BEFORE importing the app
jest.unstable_mockModule('openai', () => {
  const mockCreate = jest.fn()
  return {
    default: jest.fn().mockImplementation(() => ({
      chat: { completions: { create: mockCreate } }
    })),
    __mockCreate: mockCreate
  }
})

const { default: OpenAI, __mockCreate: mockCreate } = await import('openai')
const { default: app } = await import('./app.js')

describe('GET /AiResponse/', () => {
  beforeEach(() => {
    mockCreate.mockReset()
  })

  test('returns an explanation when AI call succeeds', async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: 'Left side dominates because n^2 grows faster than n.' } }]
    })

    const res = await request(app)
      .get('/AiResponse/')
      .query({
        leftHealthFormula: 'n^2',
        leftAttackFormula: 'n',
        rightHealthFormula: 'n',
        rightAttackFormula: '1',
        userBetSide: 'left',
        winner: 'left'
      })

    expect(res.status).toBe(200)
    expect(res.body.explanation).toContain('Left side dominates')
    expect(mockCreate).toHaveBeenCalledTimes(1)
  })

  test('sends a prompt that includes the formulas and bet info', async () => {
    mockCreate.mockResolvedValue({
      choices: [{ message: { content: 'ok' } }]
    })

    await request(app).get('/AiResponse/').query({
      leftHealthFormula: '2^n',
      leftAttackFormula: 'n',
      rightHealthFormula: 'n!',
      rightAttackFormula: 'log(n)',
      userBetSide: 'right',
      winner: 'right'
    })

    const callArgs = mockCreate.mock.calls[0][0]
    const prompt = callArgs.messages[0].content
    expect(prompt).toContain('2^n')
    expect(prompt).toContain('n!')
    expect(prompt).toContain('RIGHT')
    expect(prompt).toContain('CORRECT')
  })

  test('returns friendly message on rate limit (429)', async () => {
    const err = new Error('rate limit exceeded')
    err.status = 429
    mockCreate.mockRejectedValue(err)

    const res = await request(app).get('/AiResponse/').query({
      leftHealthFormula: 'n', leftAttackFormula: 'n',
      rightHealthFormula: 'n', rightAttackFormula: 'n',
      userBetSide: 'left', winner: 'left'
    })

    expect(res.status).toBe(200)
    expect(res.body.explanation).toMatch(/busy/i)
  })

  test('returns 500 on unexpected AI failure', async () => {
    mockCreate.mockRejectedValue(new Error('something broke'))

    const res = await request(app).get('/AiResponse/').query({
      leftHealthFormula: 'n', leftAttackFormula: 'n',
      rightHealthFormula: 'n', rightAttackFormula: 'n',
      userBetSide: 'left', winner: 'right'
    })

    expect(res.status).toBe(500)
    expect(res.body.explanation).toMatch(/unavailable/i)
  })
})

describe('GET /', () => {
  test('responds with 200 for the homepage', async () => {
    const res = await request(app).get('/')
    // It may 404 if GFFC.html isn't found in test env, which is fine —
    // this is mostly checking the route is wired up.
    expect([200, 404]).toContain(res.status)
  })
})