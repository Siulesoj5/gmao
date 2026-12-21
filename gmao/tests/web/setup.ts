import { cleanup } from '@testing-library/svelte';
import { afterEach } from 'vitest';

// Cada prueba empieza con el DOM vacío.
afterEach(() => cleanup());
