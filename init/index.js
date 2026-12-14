const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });

const mongoose = require("mongoose");
const initData = require("./data.js");
const Listing = require("../models/listing.js");
const User = require("../models/user.js");
const mbxGeocoding = require("@mapbox/mapbox-sdk/services/geocoding");
const geocodingClient = mbxGeocoding({ accessToken: process.env.MAP_TOKEN });

function getCategory(obj) {
  const t = `${obj.title} ${obj.description}`.toLowerCase();
  if (/castle/.test(t)) return "Castles";
  if (/ski|snow|arctic/.test(t)) return "Arctic";
  if (/treehouse|camp|safari/.test(t)) return "Camping";
  if (/mountain|cabin|chalet/.test(t)) return "Mountains";
  if (/pool|island|overwater|villa|beach/.test(t)) return "Amazing Pools";
  if (/loft|city|apartment|penthouse|brownstone|canal/.test(t))
    return "Iconic Cities";
  if (obj.price >= 4000) return "Trending";
  return "Rooms";
}

async function main() {
  await mongoose.connect(process.env.ATLASDB_URL);
  console.log("connected to DB");

  const owner = await User.findOne();
  if (!owner) {
    throw new Error("Pehle website par ek user signup karo, phir seed chalao");
  }

  await Listing.deleteMany({});

  const docs = [];
  for (const obj of initData.data) {
    const res = await geocodingClient
      .forwardGeocode({ query: `${obj.location}, ${obj.country}`, limit: 1 })
      .send();
    const feature = res.body.features[0];


    docs.push({
      ...obj,
      category: getCategory(obj),
      image: { url: obj.image, filename: "listingimage" },
      owner: owner._id,
      geometry: feature
        ? feature.geometry
        : { type: "Point", coordinates: [0, 0] },
    });
  }

  await Listing.insertMany(docs);
  console.log("data was initialized");
  await mongoose.connection.close();
}

main().catch((err) => {
  console.log(err);
  mongoose.connection.close();
});
