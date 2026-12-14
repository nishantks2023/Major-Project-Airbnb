const Listing = require("../models/listing");
const Booking = require("../models/booking");

const GST_RATE = 0.18;
const DAY = 24 * 60 * 60 * 1000;
const HOLD_MS = 15 * 60 * 1000; // online payment ke liye 15 minute

const todayUTC = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

module.exports.renderBookingForm = async (req, res) => {
  const listing = await Listing.findById(req.params.id);
  if (!listing) {
    req.flash("error", "Listing does not exist!");
    return res.redirect("/listings");
  }
  if (listing.owner.equals(req.user._id)) {
    req.flash("error", "You cannot book your own listing");
    return res.redirect(`/listings/${listing._id}`);
  }

  const bookedRanges = await Booking.find({
    listing: listing._id,
    status: { $in: ["Confirmed", "Pending Payment"] },
    checkOut: { $gt: todayUTC() },
  })
    .select("checkIn checkOut")
    .sort({ checkIn: 1 });

  res.render("bookings/new.ejs", { listing, bookedRanges });
};

module.exports.createBooking = async (req, res) => {
  const { id } = req.params;
  const back = `/listings/${id}/book`;

  const listing = await Listing.findById(id);
  if (!listing) {
    req.flash("error", "Listing does not exist!");
    return res.redirect("/listings");
  }
  if (listing.owner.equals(req.user._id)) {
    req.flash("error", "You cannot book your own listing");
    return res.redirect(`/listings/${id}`);
  }

  const b = req.body.booking || {};
  const checkIn = new Date(b.checkIn);
  const checkOut = new Date(b.checkOut);
  const guests = parseInt(b.guests, 10);
  const guestName = (b.guestName || "").trim();
  const phone = (b.phone || "").trim();
  const paymentMethod =
    b.paymentMethod === "Online" ? "Online" : "Pay at property";

  if (isNaN(checkIn) || isNaN(checkOut)) {
    req.flash("error", "Please select valid dates");
    return res.redirect(back);
  }
  if (checkIn < todayUTC()) {
    req.flash("error", "Check-in date cannot be in the past");
    return res.redirect(back);
  }
  if (checkOut <= checkIn) {
    req.flash("error", "Check-out must be after check-in");
    return res.redirect(back);
  }

  const nights = Math.round((checkOut - checkIn) / DAY);
  if (nights > 30) {
    req.flash("error", "Maximum stay is 30 nights");
    return res.redirect(back);
  }
  if (!guests || guests < 1 || guests > 10) {
    req.flash("error", "Guests must be between 1 and 10");
    return res.redirect(back);
  }
  if (!guestName) {
    req.flash("error", "Please enter guest name");
    return res.redirect(back);
  }
  if (!/^\d{10}$/.test(phone)) {
    req.flash("error", "Phone number must be 10 digits");
    return res.redirect(back);
  }

  const clash = await Booking.findOne({
    listing: id,
    checkIn: { $lt: checkOut },
    checkOut: { $gt: checkIn },
    $or: [
      { status: "Confirmed" },
      {
        status: "Pending Payment",
        createdAt: { $gt: new Date(Date.now() - HOLD_MS) },
      },
    ],
  });

  if (clash) {
    req.flash(
      "error",
      "Sorry, these dates are already booked. Please choose other dates.",
    );
    return res.redirect(back);
  }

  const subtotal = listing.price * nights;
  const gst = Math.round(subtotal * GST_RATE);
  const total = subtotal + gst;

  const booking = await Booking.create({
    listing: id,
    user: req.user._id,
    checkIn,
    checkOut,
    guests,
    nights,
    pricePerNight: listing.price,
    subtotal,
    gst,
    total,
    guestName,
    phone,
    paymentMethod,
    paymentStatus: paymentMethod === "Online" ? "Pending" : "Pay at property",
    status: paymentMethod === "Online" ? "Pending Payment" : "Confirmed",
  });

  if (paymentMethod === "Online") {
    req.flash(
      "success",
      "Dates held for 15 minutes. Please complete the payment.",
    );
    return res.redirect(`/bookings/${booking._id}/pay`);
  }

  req.flash("success", "Booking confirmed!");
  res.redirect(`/bookings/${booking._id}`);
};

module.exports.myBookings = async (req, res) => {
  const { status } = req.query; // confirmed | cancelled | pending | (khali = all)

  const all = await Booking.find({ user: req.user._id })
    .populate("listing")
    .sort({ createdAt: -1 });

  const counts = {
    all: all.length,
    confirmed: all.filter((b) => b.status === "Confirmed").length,
    cancelled: all.filter((b) => b.status === "Cancelled").length,
    pending: all.filter((b) => b.status === "Pending Payment").length,
  };

  const map = {
    confirmed: "Confirmed",
    cancelled: "Cancelled",
    pending: "Pending Payment",
  };
  const active = map[status] ? status : "all";
  const bookings = map[status]
    ? all.filter((b) => b.status === map[status])
    : all;

  res.render("bookings/index.ejs", { bookings, counts, active });
};

module.exports.showBooking = async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId).populate(
    "listing",
  );
  if (!booking || !booking.user.equals(req.user._id)) {
    req.flash("error", "Booking not found");
    return res.redirect("/bookings");
  }
  res.render("bookings/show.ejs", { booking });
};

module.exports.cancelBooking = async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking || !booking.user.equals(req.user._id)) {
    req.flash("error", "Booking not found");
    return res.redirect("/bookings");
  }
  if (booking.checkIn <= todayUTC()) {
    req.flash(
      "error",
      "This booking has already started, it cannot be cancelled",
    );
    return res.redirect(`/bookings/${booking._id}`);
  }
  booking.status = "Cancelled";
  if (
    booking.paymentMethod === "Online" &&
    booking.paymentStatus === "Pending"
  ) {
    booking.paymentStatus = "Cancelled";
  }
  await booking.save();
  req.flash("success", "Booking cancelled");
  res.redirect(`/bookings/${booking._id}`);
};

// Online payment 

module.exports.renderPay = async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId).populate(
    "listing",
  );
  if (!booking || !booking.user.equals(req.user._id)) {
    req.flash("error", "Booking not found");
    return res.redirect("/bookings");
  }
  if (booking.status !== "Pending Payment") {
    return res.redirect(`/bookings/${booking._id}`);
  }
  const expired = Date.now() - booking.createdAt.getTime() > HOLD_MS;
  if (expired) {
    booking.status = "Cancelled";
    booking.paymentStatus = "Cancelled";
    await booking.save();
    req.flash("error", "Payment time expired. Please book again.");
    return res.redirect(`/bookings/${booking._id}`);
  }
  res.render("bookings/pay.ejs", {
    booking,
    upiId: process.env.MERCHANT_UPI_ID || "",
    merchantName: process.env.MERCHANT_NAME || "WanderLust",
  });
};

module.exports.paymentSuccess = async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking || !booking.user.equals(req.user._id)) {
    req.flash("error", "Booking not found");
    return res.redirect("/bookings");
  }
  if (booking.status === "Pending Payment") {
    booking.status = "Confirmed";
    booking.paymentStatus = "Paid";
    booking.paymentApp = (req.body.app || "").slice(0, 30);
    await booking.save();
    req.flash("success", "Payment successful! Booking confirmed.");
  }
  res.redirect(`/bookings/${booking._id}`);
};

module.exports.paymentCancel = async (req, res) => {
  const booking = await Booking.findById(req.params.bookingId);
  if (!booking || !booking.user.equals(req.user._id)) {
    req.flash("error", "Booking not found");
    return res.redirect("/bookings");
  }
  if (booking.status === "Pending Payment") {
    booking.status = "Cancelled";
    booking.paymentStatus = "Cancelled";
    await booking.save();
    req.flash("error", "Payment cancelled. Booking not confirmed.");
  }
  res.redirect(`/bookings/${booking._id}`);
};
