import { useCallback, useEffect, useEffectEvent, useState } from 'react'

/**
 * Loads data from the API, again whenever `key` changes (e.g. a search query) or
 * `reload()` is called. Responses that arrive after a newer request are ignored.
 */
export function useApiData<T>(fetcher: () => Promise<T>, key: string = '') {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [version, setVersion] = useState(0)
  const fetchLatest = useEffectEvent(fetcher)

  useEffect(() => {
    let current = true
    fetchLatest()
      .then((result) => {
        if (current) {
          setData(result)
          setError(null)
        }
      })
      .catch((err: unknown) => {
        if (current) setError(err)
      })
    return () => {
      current = false
    }
  }, [key, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { data, error, reload }
}
