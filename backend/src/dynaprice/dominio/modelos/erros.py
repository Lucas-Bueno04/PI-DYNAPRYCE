class ErroDeDominio(Exception):
    """Raiz das violações de regra do domínio."""


class ValorInvalido(ErroDeDominio, ValueError):
    """Um objeto de valor recebeu um valor que viola sua invariante."""


class TransicaoInvalida(ErroDeDominio):
    """Uma entidade recebeu uma transição de estado não permitida."""
