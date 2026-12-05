import * as cartService from '../services/cart.service.js';
import { AppError, asyncHandler } from '../utils/appError.js';

function buyerId(req) {
  return req.user?.id;
}

export const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(buyerId(req));
  res.json(cart);
});

export const addCartItem = asyncHandler(async (req, res) => {
  const quantity = req.body?.quantity;
  const item = await cartService.addCartItem(
    buyerId(req),
    req.body?.product_id,
    Number(quantity),
    undefined
  );
  res.status(201).json(item);
});

export const updateCartItem = asyncHandler(async (req, res) => {
  if (req.body?.quantity === undefined) {
    throw new AppError(400, 'VALIDATION_ERROR', 'quantity is required');
  }
  const item = await cartService.updateCartItem(
    buyerId(req),
    req.params.itemId,
    Number(req.body.quantity)
  );
  res.json(item);
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const result = await cartService.removeCartItem(buyerId(req), req.params.itemId);
  res.json(result);
});

export const clearCart = asyncHandler(async (req, res) => {
  const result = await cartService.clearCart(buyerId(req));
  res.json(result);
});
