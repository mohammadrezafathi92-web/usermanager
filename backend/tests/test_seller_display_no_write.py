"""Seller display overlays must survive a later commit without editing shared rows."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("DATABASE_URL", "sqlite://")
os.environ.setdefault("SECRET_KEY", "seller-display-regression-only-0123456789")

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app import models
from app.routers import bot
from app.services.bot_auth import BotPrincipal

engine = create_engine("sqlite://")
models.Base.metadata.create_all(engine)
Session = sessionmaker(bind=engine, autoflush=False)
with Session() as db:
    root = models.AdminUser(username="root", hashed_password="x", is_superadmin=True)
    db.add(root)
    db.flush()
    seller = models.AdminUser(username="seller", hashed_password="x", role="seller",
                             parent_admin_id=root.id, own_support_contact_text="@seller",
                             own_payment_card_number="seller-card", own_payment_card_mode="rotate")
    pkg = models.Package(name="shared", quota_gb=20, duration_days=30, price=300000,
                         enabled=True, bot_enabled=True, seller_visible=True)
    settings = models.PanelSettings(id=1, support_contact_text="@main",
                                    payment_card_number="main-card")
    db.add_all([seller, pkg, settings])
    db.flush()
    db.add(models.PaymentCard(owner_admin_id=seller.id, card_number="seller-card", is_active=True))
    db.add(models.PackageSellerPrice(package_id=pkg.id, seller_admin_id=seller.id, price=450000))
    db.commit()
    seller_id, package_id = seller.id, pkg.id
    principal = BotPrincipal.internal(None)
    displayed = bot.list_packages(owner_admin_id=seller_id, db=db, principal=principal)
    assert displayed[0].price == 450000
    payment = bot.get_payment_info(owner_admin_id=seller_id, db=db, principal=principal)
    assert payment.support_contact_text == "@seller"
    assert payment.payment_card_number == "seller-card"
    # Card rotation commits inside this read path, as in Mini App home.
    db.expire_all()
    assert db.get(models.Package, package_id).price == 300000, "card rotation saved seller price"
    assert db.get(models.PanelSettings, 1).support_contact_text == "@main", "card rotation saved seller support"
    # A subsequent write in the same request must not persist display values.
    seller.display_name = "another legitimate write"
    db.commit()

with Session() as db:
    assert db.get(models.Package, package_id).price == 300000, "seller display overwrote base price"
    assert db.get(models.PanelSettings, 1).support_contact_text == "@main", "seller display overwrote support"
    assert db.get(models.PanelSettings, 1).payment_card_number == "main-card", "seller display overwrote card"
    shared = bot.list_packages(owner_admin_id=None, db=db, principal=principal)
    assert shared[0].price == 300000
    assert bot.get_payment_info(owner_admin_id=None, db=db, principal=principal).support_contact_text == "@main"

print("PASS: seller display never changes shared prices or payment/support settings")
