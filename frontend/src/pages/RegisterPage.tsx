import {
  Alert,
  Anchor,
  Button,
  Divider,
  Grid,
  Loader,
  PasswordInput,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { authApi } from '../api/auth'
import { ApiError } from '../api/client'
import { AuthCard } from '../components/AuthCard'
import {
  UF_LIST,
  formatCep,
  formatCpf,
  formatDate,
  formatPhone,
  isValidCpf,
  onlyDigits,
  parseBrDate,
} from '../utils/br'

interface RegisterValues {
  full_name: string
  cpf: string
  birth_date: string
  email: string
  phone: string
  cep: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
  password: string
  password_confirm: string
}

const MIN_PASSWORD_LENGTH = 10

export function RegisterPage() {
  const { t } = useTranslation()
  const [done, setDone] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [cepLoading, setCepLoading] = useState(false)

  const required = (value: string) => (value.trim() ? null : t('validation.required'))

  const form = useForm<RegisterValues>({
    initialValues: {
      full_name: '',
      cpf: '',
      birth_date: '',
      email: '',
      phone: '',
      cep: '',
      street: '',
      number: '',
      complement: '',
      neighborhood: '',
      city: '',
      state: '',
      password: '',
      password_confirm: '',
    },
    validate: {
      full_name: (value) =>
        value.trim().split(/\s+/).length >= 2 ? null : t('validation.fullName'),
      cpf: (value) => (isValidCpf(value) ? null : t('validation.cpf')),
      birth_date: (value) => (parseBrDate(value) ? null : t('validation.date')),
      email: (value) => (/^\S+@\S+\.\S+$/.test(value) ? null : t('validation.email')),
      phone: (value) => (onlyDigits(value).length >= 10 ? null : t('validation.phone')),
      cep: (value) => (onlyDigits(value).length === 8 ? null : t('validation.cep')),
      street: required,
      number: required,
      neighborhood: required,
      city: required,
      state: required,
      password: (value) =>
        value.length >= MIN_PASSWORD_LENGTH
          ? null
          : t('validation.passwordLength', { count: MIN_PASSWORD_LENGTH }),
      password_confirm: (value, values) =>
        value === values.password ? null : t('validation.passwordMatch'),
    },
  })

  async function fillAddressFromCep(cep: string) {
    setCepLoading(true)
    try {
      const address = await authApi.lookupCep(cep)
      form.setValues({
        street: address.street,
        neighborhood: address.neighborhood,
        city: address.city,
        state: address.state,
      })
      form.clearFieldError('cep')
    } catch (err) {
      // Lookup failures are not fatal: the address can still be typed by hand.
      form.setFieldError(
        'cep',
        err instanceof ApiError && err.code === 'cep_not_found'
          ? t('auth.register.cepNotFound')
          : t('auth.register.cepUnavailable'),
      )
    } finally {
      setCepLoading(false)
    }
  }

  function handleCepChange(value: string) {
    const formatted = formatCep(value)
    form.setFieldValue('cep', formatted)
    const digits = onlyDigits(formatted)
    if (digits.length === 8) void fillAddressFromCep(digits)
  }

  async function handleSubmit(values: RegisterValues) {
    setFormError(null)
    try {
      const response = await authApi.register({
        full_name: values.full_name.trim(),
        cpf: onlyDigits(values.cpf),
        birth_date: parseBrDate(values.birth_date) ?? '',
        email: values.email.trim(),
        phone: onlyDigits(values.phone),
        cep: onlyDigits(values.cep),
        street: values.street.trim(),
        number: values.number.trim(),
        complement: values.complement.trim(),
        neighborhood: values.neighborhood.trim(),
        city: values.city.trim(),
        state: values.state,
        password: values.password,
      })
      setDone(response.detail)
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length > 0) {
        const { non_field_errors: nonField, ...fields } = err.fieldErrors
        form.setErrors(fields)
        if (nonField) setFormError(nonField)
      } else {
        setFormError(err instanceof ApiError ? err.message : t('errors.unexpected'))
      }
    }
  }

  if (done) {
    return (
      <AuthCard title={t('auth.register.doneTitle')}>
        <Alert color="green">{done}</Alert>
        <Text size="sm">{t('auth.register.doneHint')}</Text>
        <Anchor component={Link} to="/login">
          {t('auth.backToLogin')}
        </Anchor>
      </AuthCard>
    )
  }

  return (
    <AuthCard title={t('auth.register.title')} subtitle={t('auth.register.subtitle')} size="sm">
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Stack>
          {formError && <Alert color="red">{formError}</Alert>}

          <Divider label={t('auth.register.personalData')} labelPosition="left" />
          <TextInput
            label={t('fields.fullName')}
            autoComplete="name"
            withAsterisk
            {...form.getInputProps('full_name')}
          />
          <Grid>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <TextInput
                label={t('fields.cpf')}
                placeholder="000.000.000-00"
                inputMode="numeric"
                withAsterisk
                {...form.getInputProps('cpf')}
                onChange={(e) => form.setFieldValue('cpf', formatCpf(e.currentTarget.value))}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <TextInput
                label={t('fields.birthDate')}
                placeholder={t('fields.datePlaceholder')}
                inputMode="numeric"
                autoComplete="bday"
                withAsterisk
                {...form.getInputProps('birth_date')}
                onChange={(e) =>
                  form.setFieldValue('birth_date', formatDate(e.currentTarget.value))
                }
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <TextInput
                label={t('fields.email')}
                type="email"
                autoComplete="email"
                withAsterisk
                {...form.getInputProps('email')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <TextInput
                label={t('fields.phone')}
                placeholder="(00) 00000-0000"
                inputMode="tel"
                autoComplete="tel-national"
                withAsterisk
                {...form.getInputProps('phone')}
                onChange={(e) => form.setFieldValue('phone', formatPhone(e.currentTarget.value))}
              />
            </Grid.Col>
          </Grid>

          <Divider label={t('auth.register.address')} labelPosition="left" />
          <Grid>
            <Grid.Col span={{ base: 12, sm: 4 }}>
              <TextInput
                label={t('fields.cep')}
                placeholder="00000-000"
                inputMode="numeric"
                autoComplete="postal-code"
                withAsterisk
                rightSection={cepLoading ? <Loader size="xs" /> : null}
                {...form.getInputProps('cep')}
                onChange={(e) => handleCepChange(e.currentTarget.value)}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 8 }}>
              <TextInput
                label={t('fields.street')}
                withAsterisk
                {...form.getInputProps('street')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 4 }}>
              <TextInput
                label={t('fields.number')}
                withAsterisk
                {...form.getInputProps('number')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 6, sm: 8 }}>
              <TextInput label={t('fields.complement')} {...form.getInputProps('complement')} />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 5 }}>
              <TextInput
                label={t('fields.neighborhood')}
                withAsterisk
                {...form.getInputProps('neighborhood')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 8, sm: 5 }}>
              <TextInput label={t('fields.city')} withAsterisk {...form.getInputProps('city')} />
            </Grid.Col>
            <Grid.Col span={{ base: 4, sm: 2 }}>
              <Select
                label={t('fields.state')}
                data={[...UF_LIST]}
                searchable
                withAsterisk
                {...form.getInputProps('state')}
              />
            </Grid.Col>
          </Grid>

          <Divider label={t('auth.register.passwordSection')} labelPosition="left" />
          <Grid>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <PasswordInput
                label={t('fields.password')}
                description={t('auth.register.passwordHint', { count: MIN_PASSWORD_LENGTH })}
                autoComplete="new-password"
                withAsterisk
                {...form.getInputProps('password')}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, sm: 6 }}>
              <PasswordInput
                label={t('fields.passwordConfirm')}
                autoComplete="new-password"
                withAsterisk
                {...form.getInputProps('password_confirm')}
              />
            </Grid.Col>
          </Grid>

          <Button type="submit" loading={form.submitting} fullWidth mt="sm">
            {t('auth.register.submit')}
          </Button>
          <Anchor component={Link} to="/login" size="sm" ta="center">
            {t('auth.register.haveAccount')}
          </Anchor>
        </Stack>
      </form>
    </AuthCard>
  )
}
