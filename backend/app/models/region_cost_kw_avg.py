from datetime import datetime
from .. import db


class RegionCostKwAvg(db.Model):
    __tablename__ = 'region_cost_kw_avgs'

    id = db.Column(db.Integer, primary_key=True)
    grouping_scheme = db.Column(db.String(32), nullable=False, default='geo')
    level1 = db.Column(db.String(64), nullable=False)
    level2 = db.Column(db.String(64), nullable=False)
    item = db.Column(db.String(128), nullable=False)
    avg_value = db.Column(db.Float, nullable=True)
    sample_count = db.Column(db.Integer, nullable=False, default=0)
    updated_at = db.Column(db.DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (
        db.UniqueConstraint('grouping_scheme', 'level1', 'level2', 'item', name='uq_region_cost_kw_avg'),
        db.Index('ix_region_cost_kw_avg_region', 'grouping_scheme', 'level1', 'level2'),
    )

