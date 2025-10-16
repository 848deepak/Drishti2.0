// Google Maps loader utility to prevent multiple script loading
let isGoogleMapsLoaded = false;
let loadPromise: Promise<void> | null = null;

export function loadGoogleMaps(apiKey: string, params: { version?: string; libraries?: string[] } = {}): Promise<void> {
  // Return existing promise if already loading
  if (loadPromise) {
    return loadPromise;
  }

  // Return resolved promise if already loaded
  if (isGoogleMapsLoaded || (typeof window !== 'undefined' && (window as any).google?.maps)) {
    isGoogleMapsLoaded = true;
    return Promise.resolve();
  }

  // Create new loading promise
  loadPromise = new Promise<void>((resolve, reject) => {
    if (typeof window === 'undefined') {
      resolve();
      return;
    }

    const query = new URLSearchParams({ 
      key: apiKey, 
      v: params.version || 'weekly' 
    });
    
    if (params.libraries && params.libraries.length) {
      query.set('libraries', params.libraries.join(','));
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${query.toString()}`;
    script.async = true;
    script.defer = true;
    
    script.onload = () => {
      isGoogleMapsLoaded = true;
      loadPromise = null;
      resolve();
    };
    
    script.onerror = (e) => {
      loadPromise = null;
      reject(new Error('Failed to load Google Maps JS API'));
    };
    
    document.head.appendChild(script);
  });

  return loadPromise;
}

export function isGoogleMapsReady(): boolean {
  return isGoogleMapsLoaded || (typeof window !== 'undefined' && !!(window as any).google?.maps);
}
