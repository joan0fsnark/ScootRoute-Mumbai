import axios from 'axios';

export function routingErrorMessage(error: unknown, speed: string, unit = 'mph'): string {
  if (!axios.isAxiosError(error)) {
    return 'The routing service returned an unreadable route. Try again.';
  }

  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return `The route request at ${speed} ${unit} timed out. Try again.`;
  }

  if (!error.response) {
    return 'Couldn’t reach the routing service. Try again shortly.';
  }

  const { status, data } = error.response;
  if (status === 422 && data?.code === 'NO_HIGHWAY_FREE_ROUTE') {
    return 'We couldn’t find a route that meets your scooter’s restrictions. Try moving your start or destination to a nearby local street.';
  }
  if (status === 503 && data?.code === 'HIGHWAY_CHECK_FAILED') {
    return 'Couldn’t verify freeway avoidance. Please try again shortly.';
  }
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
