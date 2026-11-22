from fastapi import APIRouter

from dynaprice.adaptadores.entrada.api.rotas import (
    auth,
    carteira,
    cotacoes,
    federacao,
    operacao,
    precificacao,
    saude,
    usuarios,
)

ROTEADORES: tuple[APIRouter, ...] = (
    saude.roteador,
    auth.roteador,
    federacao.roteador,
    usuarios.roteador,
    precificacao.roteador,
    cotacoes.roteador,
    operacao.roteador,
    carteira.roteador,
)
