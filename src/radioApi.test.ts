import { describe,it,expect } from 'vitest'
import { safeStreamUrl } from './radioApi'

describe('safeStreamUrl',()=>{
 it('accepts HTTPS and HTTP streams',()=>{expect(safeStreamUrl('https://radio.example/live.mp3')).toBe('https://radio.example/live.mp3');expect(safeStreamUrl('http://radio.example/live')).toBe('http://radio.example/live')})
 it('rejects unsafe protocols and credentials',()=>{expect(safeStreamUrl('javascript:alert(1)')).toBeNull();expect(safeStreamUrl('ftp://example.com/a')).toBeNull();expect(safeStreamUrl('https://user:pass@example.com/a')).toBeNull()})
})
