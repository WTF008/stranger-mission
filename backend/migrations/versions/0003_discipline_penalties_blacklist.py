"""discipline: penalties, blacklist, auto-block

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-03
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = '0003'
down_revision: Union[str, None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('penalty_count', sa.Integer(), server_default='0', nullable=False))
    op.add_column('users', sa.Column('exit_strikes', sa.Integer(), server_default='0', nullable=False))
    op.add_column('users', sa.Column('blacklist_count', sa.Integer(), server_default='0', nullable=False))
    op.add_column('users', sa.Column('blacklisted_until', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('block_reason', sa.String(length=30), nullable=True))
    op.create_table('user_penalties',
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('team_id', sa.Uuid(), nullable=True),
        sa.Column('kind', sa.String(length=30), nullable=False),
        sa.Column('xp_delta', sa.Integer(), nullable=False),
        sa.Column('action', sa.String(length=20), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_penalties_user_id_users'), ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['team_id'], ['teams.id'], name=op.f('fk_user_penalties_team_id_teams'), ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_user_penalties')),
    )
    op.create_index(op.f('ix_user_penalties_user_id'), 'user_penalties', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_user_penalties_user_id'), table_name='user_penalties')
    op.drop_table('user_penalties')
    for c in ('block_reason', 'blacklisted_until', 'blacklist_count', 'exit_strikes', 'penalty_count'):
        op.drop_column('users', c)
