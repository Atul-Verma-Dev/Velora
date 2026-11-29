"""Machine-checked description of the Velora storefront UI.

This module is the support assistant's only source of facts about the
interface. Nothing here is guessed: `backend/tests/test_site_knowledge.py`

* asserts every route below exists in `frontend/src/App.jsx`, and that every
  route in `App.jsx` is represented here, and
* asserts every UI label below appears literally in the frontend source.

So if a label is renamed or a page is removed, the test fails instead of the
assistant confidently describing something that is not on screen.

The assistant still has no access to the catalogue, stock, prices or orders:
this is a description of the interface, not a query tool.
"""

# name -> one line of what the page actually contains. keys in `labels` are
# visible English interface text that must exist in the frontend.
PAGES: list[dict] = [
    {
        "route": "/",
        "name": "Home",
        "what": "hero banner, department tiles, new arrivals and a service strip",
        "labels": ["Shop", "New in", "Wishlist"],
    },
    {
        "route": "/shop",
        "name": "Shop",
        "what": "the full catalogue grid with a filter panel and a sort control",
        "labels": ["Filters", "Clear all", "Price", "Brand", "Size", "Colour"],
    },
    {
        "route": "/new",
        "name": "New in",
        "what": "the same catalogue grid, limited to recently added pieces",
        "labels": ["New in"],
    },
    {
        "route": "/search",
        "name": "Search",
        "what": (
            "plain-language search results. The header search box accepts a sentence, "
            "and a camera icon beside it opens image search. The page shows a "
            "'WHAT VELORA UNDERSTOOD' block where the parsed category, budget ceiling, "
            "occasion, colours and exclusions can be edited, then filters and sort"
        ),
        "labels": ["Add an image", "WHAT VELORA UNDERSTOOD", "Search"],
    },
    {
        "route": "/product/<id>",
        "name": "Product",
        "what": (
            "gallery with zoom, colour swatches, size buttons, a size chart, a delivery "
            "check with a pincode box, specifications, reviews with photos, related "
            "pieces, add to bag, wishlist heart and the seller block. The pincode box "
            "exists only here and in the checkout address form"
        ),
        "labels": ["Size guide", "Add to bag", "Reviews", "Delivery", "Pincode"],
    },
    {
        "route": "/fit",
        "name": "Fit",
        "what": (
            "two modes. Fast Path asks height, weight, body shape, usual size, anchor "
            "brand and fit preference (no camera). Precision Scan takes chest, waist, "
            "hip and foot measurements you type, with optional reference photos picked "
            "from the device; camera access is never requested automatically"
        ),
        "labels": ["Fast Path", "Precision Scan"],
    },
    {
        "route": "/cart",
        "name": "Bag",
        "what": (
            "quantity changes, move to wishlist, remove, delivery estimate, coupon box "
            "and Complete the Look suggestions. There is no pincode field here"
        ),
        "labels": ["Complete the Look", "Coupon", "Checkout"],
    },
    {
        "route": "/checkout",
        "name": "Checkout",
        "what": (
            "four steps: address, delivery (standard or express), payment (UPI, card or "
            "cash on delivery, demo only) and review, then the confirmation page"
        ),
        "labels": ["Address", "Delivery", "Payment", "Review"],
    },
    {
        "route": "/account",
        "also": ["/account/profile"],
        "name": "Your account",
        "what": "account overview with orders, addresses, reviews and the fit profile",
        "labels": ["Your account", "Orders & returns", "Your reviews"],
    },
    {
        "route": "/account/orders",
        "also": ["/account/orders/:orderId"],
        "name": "Orders & returns",
        "what": (
            "every past order with its status, tracking timeline, invoice lines and a "
            "return request. This is also what the footer's 'Track an order' opens; "
            "there is no separate tracking page"
        ),
        "labels": ["Orders & returns", "Track an order"],
    },
    {
        "route": "/account/addresses",
        "name": "Saved addresses",
        "what": "the address book, with a default address and edit/delete",
        "labels": ["Address"],
    },
    {
        "route": "/account/reviews",
        "name": "Your reviews",
        "what": "the reviews this shopper has written, reached from the account menu",
        "labels": ["Your reviews"],
    },
    {
        "route": "/wishlist",
        "name": "Wishlist",
        "what": "saved pieces, kept in this browser, with move to bag",
        "labels": ["Wishlist"],
    },
    {
        "route": "/order-confirmation/:id",
        "name": "Order confirmation",
        "what": "the order summary shown straight after placing an order, with the delivering-to address",
        "labels": ["Delivery"],
    },
    {
        "route": "/size-guide",
        "name": "Size guide",
        "what": "the measurement charts; the product page's size chart button opens the same data",
        "labels": ["Size guide"],
    },
    {
        "route": "/help",
        "also": ["/help/:section"],
        "name": "Help",
        "what": "shipping, returns, size and grievance guidance as static pages",
        "labels": ["Shipping information", "Returns & refunds", "Grievance officer"],
    },
    {
        "route": "/about",
        "also": ["/policies/:slug"],
        "name": "About and policies",
        "what": "the brand story plus the static policy pages (privacy, terms and similar)",
        "labels": ["About"],
    },
    {
        "route": "/login",
        "name": "Sign in",
        "what": "the demo sign-in screen that switches between the shopper, seller and operations roles",
        "labels": ["Sign in"],
    },
    {
        "route": "/sell",
        "name": "Become a seller",
        "what": "the seller application form",
        "labels": ["Become a seller"],
    },
    {
        "route": "/partner",
        "also": ["/partner/:section"],
        "name": "Partner Hub",
        "what": (
            "seller-only console for catalogue, orders, returns and settlements. It "
            "needs a seller login; shoppers cannot open it"
        ),
        "labels": ["Partner Hub"],
    },
    {
        "route": "/operations",
        "also": ["/operations/:section"],
        "name": "Operations",
        "what": "the internal operations console. It needs an operations login and is not part of shopping",
        "labels": ["Operations"],
    },
]

# Facts about the storefront itself that are not a page of their own.
FACTS: list[str] = [
    "The header has the logo, department navigation, a search box with a camera icon for image search, a language dropdown, the account menu, the wishlist and the bag.",
    "The language dropdown sits in the header on the right, beside the account, wishlist and bag icons. It switches the interface between English and हिन्दी and remembers the choice.",
    "Image search is supported: 'Add an image' or dragging a JPG/PNG onto the search drop zone. The image is read in the browser to extract palette and tone and is never uploaded.",
    "Filters apply instantly when a chip or checkbox is chosen. The only button in the filter panel is Clear all — there is no Apply button, and no price slider (preset ranges plus minimum and maximum amount fields).",
    "The coupon code is VELORA10: 10% off bags of ₹1,999 or more.",
    "Delivery is free from ₹1,499, otherwise ₹79 standard; express is ₹99. Standard takes 3–6 business days, express 2–3.",
    "Returns: 7 days from delivery, unworn with tags; made-to-order pieces are excluded.",
    "Reviews can be added from a product page after a delivered order. A shopper can attach one photo to a review. Reviews appear in the product page's reviews section.",
    "Checkout payments are a demonstration: no money is charged, and the order is stored in this browser and the demo backend.",
]

# Things shoppers commonly ask about that this storefront does not have. The
# assistant must say so plainly instead of inventing them.
ABSENT: list[str] = [
    "No customer-care phone number, email address, live chat or callback. The support widget is the only support channel, so never tell a shopper to 'contact support'.",
    "No mobile app, WhatsApp ordering, store locator, international shipping, gift cards, gift wrapping, loyalty points, wallet or store credit.",
    "No real payments — checkout is a demo and nothing is charged.",
    "No separate 'Order History' page: orders live under 'Orders & returns'.",
    "No 'Apply' button in filters, no price slider, no pincode check in the bag.",
    "No stock, price, order or account data is available to the support assistant; it can only explain where to look.",
]


def render_knowledge() -> str:
    """Render PAGES, FACTS and ABSENT as prompt text."""
    lines: list[str] = ["PAGES THAT EXIST (route — what is on it — visible labels you may name):"]
    for page in PAGES:
        labels = ", ".join(f'"{label}"' for label in page["labels"])
        routes = page["route"]
        if page.get("also"):
            routes += " and " + " and ".join(page["also"])
        lines.append(f"- {page['name']} ({routes}) — {page['what']}. Labels: {labels}.")
    lines.append("")
    lines.append("OTHER FACTS ABOUT THE STOREFRONT:")
    lines.extend(f"- {fact}" for fact in FACTS)
    lines.append("")
    lines.append("WHAT THIS SITE DOES NOT HAVE — say so plainly, never invent it:")
    lines.extend(f"- {item}" for item in ABSENT)
    return "\n".join(lines)
