const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const bookingSchema = new Schema({
  listing: { type: Schema.Types.ObjectId, ref: "Listing", required: true },
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  checkIn: { type: Date, required: true },
  checkOut: { type: Date, required: true },
  guests: { type: Number, required: true, min: 1 },
  nights: { type: Number, required: true },
  pricePerNight: { type: Number, required: true },
  subtotal: { type: Number, required: true },
  gst: { type: Number, required: true },
  total: { type: Number, required: true },
  guestName: { type: String, required: true },
  phone: { type: String, required: true },

 
  paymentMethod: {
    type: String,
    enum: ["Pay at property", "Online"],
    default: "Pay at property",
  },
  paymentStatus: {
    type: String,
    enum: ["Pay at property", "Pending", "Paid", "Cancelled"],
    default: "Pay at property",
  },
  paymentApp: { type: String, default: "" },
  status: {
    type: String,
    enum: ["Confirmed", "Cancelled", "Pending Payment"],
    default: "Confirmed",
  },

  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Booking", bookingSchema);
