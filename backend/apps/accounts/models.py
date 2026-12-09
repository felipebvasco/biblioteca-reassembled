from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    """Project user model.

    Defined from the start because Django cannot easily switch user models after the
    first migration. Login by CPF, roles and library membership are added in the
    authentication feature.
    """
