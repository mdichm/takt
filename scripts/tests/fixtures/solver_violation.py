# Copyright (C) 2026 TAKT
# SPDX-License-Identifier: AGPL-3.0-only
# FIXTURE DE TEST - VIOLATION TE-SEC-01 (injection volontaire pour preuve par l'echec)
# Ce fichier contient un import Prisma dans le solver : DOIT etre detecte.

from prisma import Prisma  # <<< violation : acces Prisma dans le solver (GG-10)


def main() -> None:
    client = Prisma()
    print("solver avec Prisma (violation)")


if __name__ == "__main__":
    main()