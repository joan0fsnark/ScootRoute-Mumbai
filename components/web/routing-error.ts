import axios from 'axios';

export function routingErrorMessage(error: unknown, speed: string, unit = 'mph'): string {
  if (!axios.isAxiosError(error)) {
    return 'The routing service returned an unreadable route. Try again.';
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return `The route request at ${speed} ${unit} timed out. Try again.`;
  }

  if (!error.response) {
    return 'Couldn’t reach the routing service. The example is still available.';
  }

  const { status, data } = error.response;
  if (status >= 400 && status < 500) {
    const detail = typeof data?.error === 'string' ? data.error.trim() : '';
    if (/^no suitable edges near location\b/i.test(detail)) {
      return 'No scooter-accessible street was found near one of the pins. Try placing it on a nearby street or public entrance.';
    }
    return detail
      ? `Couldn’t route at ${speed} ${unit}. ${detail}`
      : `The routing service rejected this trip at ${speed} ${unit} (HTTP ${status}).`;
  }

  return `The routing service couldn’t calculate the trip at ${speed} ${unit} (HTTP ${status}). Try again.`;
}
