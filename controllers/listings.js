const Listing = require("../models/listing");

const mbxGeocoding = require("@mapbox/mapbox-sdk/services/geocoding");
const mapToken = process.env.MAP_TOKEN;
const geocodingClient = mbxGeocoding({ accessToken: mapToken });

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const categoryKeywords = {
  Trending: [],
  Rooms: [
    "room",
    "apartment",
    "loft",
    "penthouse",
    "condo",
    "flat",
    "brownstone",
    "bungalow",
    "cottage",
  ],
  "Iconic Cities": [
    "city",
    "downtown",
    "loft",
    "penthouse",
    "apartment",
    "canal",
    "brownstone",
    "tokyo",
    "dubai",
  ],
  Mountains: ["mountain", "cabin", "chalet", "hill", "lodge"],
  Castles: ["castle", "palace", "fort", "villa"],
  "Amazing Pools": [
    "pool",
    "infinity",
    "overwater",
    "island",
    "beachfront",
    "beach",
  ],
  Camping: ["camp", "treehouse", "safari", "tent"],
  Farms: ["farm", "vineyard", "ranch", "cottage"],
  Arctic: ["ski", "snow", "arctic", "ice"],
  Domes: ["dome", "igloo", "eco"],
  Boats: ["boat", "yacht", "houseboat", "lake", "canal"],
};

const propertyWords = {
  hotel: null,
  hotels: null,
  stay: null,
  stays: null,
  resort: ["resort", "villa", "lodge"],
  room: "Rooms",
  rooms: "Rooms",
  flat: "Rooms",
  flats: "Rooms",
  apartment: "Rooms",
  apartments: "Rooms",
  villa: "Castles",
  villas: "Castles",
  cabin: "Mountains",
  cabins: "Mountains",
  mountain: "Mountains",
  pool: "Amazing Pools",
  pools: "Amazing Pools",
  castle: "Castles",
  castles: "Castles",
  camping: "Camping",
  farm: "Farms",
  farms: "Farms",
  arctic: "Arctic",
  dome: "Domes",
  domes: "Domes",
  boat: "Boats",
  boats: "Boats",
  trending: "Trending",
};

const ignoreWords = [
  "in",
  "at",
  "near",
  "and",
  "the",
  "of",
  "for",
  "me",
  "show",
];

const fieldsMatch = (word) => {
  const re = new RegExp(escapeRegex(word), "i");
  return [
    { title: re },
    { description: re },
    { location: re },
    { country: re },
    { category: re },
  ];
};

const categoryMatch = (cat) => {
  const words = categoryKeywords[cat] || [];
  const conds = [{ category: cat }];

  if (cat === "Trending") conds.push({ price: { $gte: 4000 } });

  words.forEach((w) => {
    const re = new RegExp(escapeRegex(w), "i");
    conds.push({ title: re }, { description: re });
  });

  return { $or: conds };
};

// INDEX + SEARCH
module.exports.index = async (req, res) => {
  const { q, category } = req.query;
  const and = [];

  if (q && q.trim()) {
    const words = q
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((w) => w && !ignoreWords.includes(w));

    for (const word of words) {
      if (word in propertyWords) {
        const mapped = propertyWords[word];

        if (mapped === null) continue;

        if (Array.isArray(mapped)) {
          and.push({ $or: mapped.flatMap((m) => fieldsMatch(m)) });
        } else {
          and.push(categoryMatch(mapped));
        }
      } else {
        and.push({ $or: fieldsMatch(word) });
      }
    }
  }

  if (category && categoryKeywords[category]) {
    and.push(categoryMatch(category));
  }

  const filter = and.length ? { $and: and } : {};
  const allListings = await Listing.find(filter);

  res.render("listings/index.ejs", {
    allListings,
    q: q || "",
    category: category || "",
  });
};

module.exports.renderNewForm = (req, res) => {
  res.render("listings/new.ejs");
};

module.exports.showListing = async (req, res) => {
  const { id } = req.params;
  const listing = await Listing.findById(id)
    .populate({ path: "reviews", populate: { path: "author" } })
    .populate("owner");

  if (!listing) {
    req.flash("error", "Listing you requested for does not exist!");
    return res.redirect("/listings");
  }

  res.render("listings/show.ejs", { listing });
};

module.exports.createListing = async (req, res) => {
  const { imageUrl, ...data } = req.body.listing;

  if (!req.file && !(imageUrl && imageUrl.trim())) {
    req.flash("error", "Please upload an image or paste an image link");
    return res.redirect("/listings/new");
  }

  let response;
  try {
    response = await geocodingClient
      .forwardGeocode({ query: `${data.location}, ${data.country}`, limit: 1 })
      .send();
  } catch (e) {
    console.log("Geocoding error:", e.message);
    req.flash("error", "Location search failed, please try again");
    return res.redirect("/listings/new");
  }

  if (!response.body.features.length) {
    req.flash("error", "Location not found, please enter a valid location");
    return res.redirect("/listings/new");
  }

  const newListing = new Listing(data);
  newListing.owner = req.user._id;
  if (req.file) {
    newListing.image = { url: req.file.path, filename: req.file.filename };
  } else {
    newListing.image = { url: imageUrl.trim(), filename: "linkimage" };
  }
  newListing.geometry = response.body.features[0].geometry;

  await newListing.save();
  req.flash("success", "New Listing Created!");
  res.redirect("/listings");
};

module.exports.renderEditForm = async (req, res) => {
  const { id } = req.params;
  const listing = await Listing.findById(id);

  if (!listing) {
    req.flash("error", "Listing you requested for does not exist!");
    return res.redirect("/listings");
  }

  res.render("listings/edit.ejs", { listing });
};

module.exports.updateListing = async (req, res) => {
  const { id } = req.params;
  const { imageUrl, ...data } = req.body.listing;

  const listing = await Listing.findByIdAndUpdate(id, data, { new: true });

  if (req.file) {
    listing.image = { url: req.file.path, filename: req.file.filename };
  } else if (imageUrl && imageUrl.trim()) {
    listing.image = { url: imageUrl.trim(), filename: "linkimage" };
  }

  try {
    const response = await geocodingClient
      .forwardGeocode({
        query: `${listing.location}, ${listing.country}`,
        limit: 1,
      })
      .send();
    if (response.body.features.length) {
      listing.geometry = response.body.features[0].geometry;
    }
  } catch (e) {
    console.log("Geocoding error:", e.message);
  }

  await listing.save();
  req.flash("success", "Listing Updated!");
  res.redirect(`/listings/${id}`);
};

module.exports.destroyListing = async (req, res) => {
  const { id } = req.params;
  await Listing.findByIdAndDelete(id);
  req.flash("success", "Listing Deleted!");
  res.redirect("/listings");
};
