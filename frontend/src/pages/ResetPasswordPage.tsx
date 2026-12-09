import { Alert, Anchor, Button, PasswordInput, Stack } from '@mantine/core'
import { useForm } from '@mantine/form'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'

import { authApi } from '../api/auth'
import { ApiError } from '../api/client'
import { AuthCard } from '../components/AuthCard'

const MIN_PASSWORD_LENGTH = 10

export function ResetPasswordPage() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  const form = useForm({
    initialValues: { password: '', password_confirm: '' },
    validate: {
      password: (value: string) =>
        value.length >= MIN_PASSWORD_LENGTH
          ? null
          : t('validation.passwordLength', { count: MIN_PASSWORD_LENGTH }),
      password_confirm: (value: string, values: { password: string }) =>
        value === values.password ? null : t('validation.passwordMatch'),
    },
  })

  async function handleSubmit(values: { password: string }) {
    try {
      const response = await authApi.confirmPasswordReset(
        params.get('uid') ?? '',
        params.get('token') ?? '',
        values.password,
      )
      setResult({ ok: true, message: response.detail })
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.new_password) {
        form.setFieldError('password', err.fieldErrors.new_password)
        return
      }
      setResult({
        ok: false,
        message: err instanceof ApiError ? err.message : t('errors.unexpected'),
      })
    }
  }

  if (result?.ok) {
    return (
      <AuthCard title={t('auth.reset.title')}>
        <Alert color="green">{result.message}</Alert>
        <Anchor component={Link} to="/login">
          {t('auth.backToLogin')}
        </Anchor>
      </AuthCard>
    )
  }

  return (
    <AuthCard title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')}>
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Stack>
          {result && <Alert color="red">{result.message}</Alert>}
          <PasswordInput
            label={t('fields.newPassword')}
            description={t('auth.register.passwordHint', { count: MIN_PASSWORD_LENGTH })}
            autoComplete="new-password"
            {...form.getInputProps('password')}
          />
          <PasswordInput
            label={t('fields.passwordConfirm')}
            autoComplete="new-password"
            {...form.getInputProps('password_confirm')}
          />
          <Button type="submit" loading={form.submitting} fullWidth>
            {t('auth.reset.submit')}
          </Button>
        </Stack>
      </form>
    </AuthCard>
  )
}
