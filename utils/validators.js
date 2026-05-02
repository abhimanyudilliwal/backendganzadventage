const ALLOWED_ROLES = ['user', 'provider'];
const VALID_COMBO_ITEMS = ['bike', 'camping', 'rafting'];

const isValidServiceTypeSlug = (type) =>
  typeof type === 'string' &&
  type.length >= 1 &&
  type.length <= 64 &&
  /^[a-z0-9]+(-[a-z0-9]+)*$/.test(type);
const VALID_BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled'];

const isPositiveInteger = (value) => Number.isInteger(value) && value > 0;

const isValidDateString = (value) => {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
};

const buildValidationError = (errors) => {
  const firstError = Object.values(errors)[0] || 'Invalid input';
  return { error: firstError, errors };
};

const validateRegisterPayload = (payload = {}) => {
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';
  const role = ALLOWED_ROLES.includes(payload.role) ? payload.role : 'user';

  const errors = {};
  if (!name) errors.name = 'Name is required';
  if (!email) errors.email = 'Email is required';
  if (!password) errors.password = 'Password is required';

  if (name && (name.length < 2 || name.length > 80)) {
    errors.name = 'Name must be between 2 and 80 characters';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please provide a valid email address';
  }
  if (password && (password.length < 6 || password.length > 100)) {
    errors.password = 'Password must be between 6 and 100 characters';
  }

  if (Object.keys(errors).length) {
    return buildValidationError(errors);
  }

  return { data: { name, email, password, role } };
};

const validateLoginPayload = (payload = {}) => {
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const password = typeof payload.password === 'string' ? payload.password : '';

  const errors = {};
  if (!email) errors.email = 'Email is required';
  if (!password) errors.password = 'Password is required';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Please provide a valid email address';
  }

  if (Object.keys(errors).length) {
    return buildValidationError(errors);
  }

  return { data: { email, password } };
};

const validateServicePayload = (payload = {}, { requireAll = true } = {}) => {
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const type = typeof payload.type === 'string' ? payload.type.trim() : '';
  const price = Number(payload.price);
  const location = typeof payload.location === 'string' ? payload.location.trim() : '';
  const phone = typeof payload.phone === 'string' ? payload.phone.trim() : '';
  const image = typeof payload.image === 'string' ? payload.image.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';
  const comboItems = Array.isArray(payload.combo_items)
    ? payload.combo_items.filter((item) => VALID_COMBO_ITEMS.includes(item))
    : [];

  const rawProviderId = payload.provider_id ?? payload.providerId;
  let provider_id;
  if (rawProviderId !== undefined && rawProviderId !== null && String(rawProviderId).trim() !== '') {
    const n = Number(rawProviderId);
    if (!isPositiveInteger(n)) {
      provider_id = NaN;
    } else {
      provider_id = n;
    }
  }

  const errors = {};
  if (requireAll && !title) errors.title = 'Title is required';
  if (requireAll && !type) errors.type = 'Type is required';
  if (requireAll && !location) errors.location = 'Location is required';
  if (requireAll && !phone) errors.phone = 'Phone number is required';
  if (requireAll && Number.isNaN(price)) errors.price = 'Price is required';

  if (Number.isNaN(provider_id)) {
    errors.provider_id = 'Invalid listing owner id';
  }

  if (title && (title.length < 3 || title.length > 120)) {
    errors.title = 'Title must be between 3 and 120 characters';
  }
  if (type && !isValidServiceTypeSlug(type)) {
    errors.type = 'Invalid type: use lowercase slug (letters, numbers, hyphens), max 64 chars';
  }
  if (!Number.isFinite(price) || price <= 0) {
    errors.price = 'Price must be a valid number greater than 0';
  }
  if (location && (location.length < 2 || location.length > 120)) {
    errors.location = 'Location must be between 2 and 120 characters';
  }
  if (phone && !/^\+?[0-9]{10,15}$/.test(phone)) {
    errors.phone = 'Phone number must be 10 to 15 digits (optional + prefix)';
  }
  if (type === 'combo' && comboItems.length < 2) {
    errors.combo_items = 'Combo service must include at least 2 items (bike/camping/rafting)';
  }
  if (image && !/^https?:\/\/.+/i.test(image)) {
    errors.image = 'Image must be a valid URL starting with http or https';
  }
  if (description && description.length > 1000) {
    errors.description = 'Description cannot be more than 1000 characters';
  }

  if (Object.keys(errors).length) {
    return buildValidationError(errors);
  }

  return {
    data: {
      title,
      type,
      price,
      location,
      phone,
      image: image || null,
      description: description || null,
      combo_items: type === 'combo' ? comboItems : [],
      provider_id: provider_id !== undefined && !Number.isNaN(provider_id) ? provider_id : undefined,
    },
  };
};

const validateShopCreatePayload = (payload = {}) => {
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const rawUserId = payload.user_id ?? payload.userId;
  let user_id;
  if (rawUserId !== undefined && rawUserId !== null && String(rawUserId).trim() !== '') {
    const n = Number(rawUserId);
    if (!isPositiveInteger(n)) user_id = NaN;
    else user_id = n;
  }

  const errors = {};
  if (!name) errors.name = 'Shop name is required';
  if (name && (name.length < 3 || name.length > 120)) {
    errors.name = 'Shop name must be between 3 and 120 characters';
  }
  if (Number.isNaN(user_id)) errors.user_id = 'Invalid user id';

  if (Object.keys(errors).length) {
    return buildValidationError(errors);
  }
  return { data: { name, user_id } };
};

const validateShopPatchPayload = (payload = {}) => {
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const errors = {};
  if (!name) errors.name = 'Shop name is required';
  if (name && (name.length < 3 || name.length > 120)) {
    errors.name = 'Shop name must be between 3 and 120 characters';
  }
  if (Object.keys(errors).length) {
    return buildValidationError(errors);
  }
  return { data: { name } };
};

const validateBookingPayload = (payload = {}) => {
  const rawServiceId = payload.serviceId ?? payload.service_id;
  const serviceId = Number(rawServiceId);
  const quantity = Number(payload.quantity);
  const date = payload.date;

  const errors = {};
  if (!serviceId) errors.service_id = 'Service is required';
  if (!date) errors.date = 'Date is required';
  if (!quantity) errors.quantity = 'Quantity is required';

  if (serviceId && !isPositiveInteger(serviceId)) {
    errors.service_id = 'service_id must be a positive integer';
  }
  if (quantity && !isPositiveInteger(quantity)) {
    errors.quantity = 'Quantity must be a positive integer';
  }
  if (quantity > 20) {
    errors.quantity = 'Quantity cannot exceed 20';
  }
  if (date && !isValidDateString(date)) {
    errors.date = 'Date must be a valid date';
  }

  const selectedDate = new Date(date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  selectedDate.setHours(0, 0, 0, 0);
  if (selectedDate < today) {
    errors.date = 'Booking date cannot be in the past';
  }

  if (Object.keys(errors).length) {
    return buildValidationError(errors);
  }

  return { data: { service_id: serviceId, date, quantity } };
};

const validateBookingStatus = (status) => VALID_BOOKING_STATUSES.includes(status);

const validateIdParam = (id) => isPositiveInteger(Number(id));

const ADMIN_ROLES = ['user', 'provider', 'admin'];

/** Admin PATCH booking: at least one of date, quantity; no “past date” rule. */
const validateAdminBookingDetailsPatch = (payload = {}) => {
  const hasDate = payload.date !== undefined && payload.date !== null && String(payload.date).trim() !== '';
  const hasQty =
    payload.quantity !== undefined && payload.quantity !== null && String(payload.quantity).trim() !== '';
  if (!hasDate && !hasQty) {
    return buildValidationError({ _form: 'Send date and/or quantity to update' });
  }
  const errors = {};
  let date;
  if (hasDate) {
    date = typeof payload.date === 'string' ? payload.date.trim() : String(payload.date);
    if (!isValidDateString(date)) errors.date = 'Invalid date';
  }
  let quantity;
  if (hasQty) {
    quantity = Number(payload.quantity);
    if (!isPositiveInteger(quantity) || quantity > 20) {
      errors.quantity = 'Quantity must be a positive integer up to 20';
    }
  }
  if (Object.keys(errors).length) return buildValidationError(errors);
  return { data: { date, quantity } };
};

/** Admin PATCH user: optional name, email, role, password (password min 6 if sent). */
const validateAdminUserPatch = (payload = {}) => {
  const updates = {};
  const errors = {};

  if (payload.name !== undefined) {
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (name.length < 2 || name.length > 80) errors.name = 'Name must be between 2 and 80 characters';
    else updates.name = name;
  }
  if (payload.email !== undefined) {
    const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = 'Please provide a valid email address';
    } else updates.email = email;
  }
  if (payload.role !== undefined) {
    if (!ADMIN_ROLES.includes(payload.role)) errors.role = 'Invalid role';
    else updates.role = payload.role;
  }
  if (payload.password !== undefined && payload.password !== null && String(payload.password) !== '') {
    const password = typeof payload.password === 'string' ? payload.password : '';
    if (password.length < 6 || password.length > 100) {
      errors.password = 'Password must be between 6 and 100 characters';
    } else updates.password = password;
  }

  if (Object.keys(updates).length === 0) {
    return buildValidationError({ _form: 'No valid fields to update' });
  }
  if (Object.keys(errors).length) return buildValidationError(errors);
  return { data: updates };
};

module.exports = {
  validateRegisterPayload,
  validateLoginPayload,
  validateServicePayload,
  validateShopCreatePayload,
  validateShopPatchPayload,
  validateBookingPayload,
  validateBookingStatus,
  validateIdParam,
  validateAdminBookingDetailsPatch,
  validateAdminUserPatch,
};
