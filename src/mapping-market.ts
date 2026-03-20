import { Address, BigInt } from "@graphprotocol/graph-ts";
import {
  BuyPriceAccepted,
  BuyPriceCanceled,
  BuyPriceSet,
  ReserveAuctionBidPlaced,
  ReserveAuctionCanceled,
  ReserveAuctionCreated,
  ReserveAuctionFinalized,
} from "../generated/FoundationMarket/FoundationMarket";
import { Auction, Bid, Listing, ProtocolStats, Sale, Token, User } from "../generated/schema";

function getTokenEntityId(nftContract: Address, tokenId: BigInt): string {
  return nftContract.toHexString() + "-" + tokenId.toString();
}

function getUser(id: string): User {
  let user = User.load(id);
  if (user == null) {
    user = new User(id);
    user.save();
  }
  return user as User;
}

function getOrCreateToken(nftContract: Address, tokenId: BigInt, ownerId: string): Token {
  let tokenEntityId = getTokenEntityId(nftContract, tokenId);
  let token = Token.load(tokenEntityId);

  if (token == null) {
    token = new Token(tokenEntityId);
    token.contract = nftContract;
    token.tokenId = tokenId;
    token.owner = ownerId;
    token.isListed = false;
  }

  return token as Token;
}

function getAuctionEntityId(auctionId: BigInt): string {
  return auctionId.toString();
}

function getProtocolStats(): ProtocolStats {
  let stats = ProtocolStats.load("global");
  if (stats == null) {
    stats = new ProtocolStats("global");
    stats.totalVolume = BigInt.zero();
    stats.saleCount = BigInt.zero();
    stats.save();
  }
  return stats as ProtocolStats;
}

export function handleBuyPriceSet(event: BuyPriceSet): void {
  let sellerId = event.params.seller.toHexString();
  getUser(sellerId);

  let token = getOrCreateToken(event.params.nftContract, event.params.tokenId, sellerId);
  token.owner = sellerId;
  token.isListed = true;
  token.save();

  let listingId = getTokenEntityId(event.params.nftContract, event.params.tokenId);
  let listing = Listing.load(listingId);

  if (listing == null) {
    listing = new Listing(listingId);
    listing.createdAt = event.block.timestamp;
  }

  listing.token = token.id;
  listing.seller = sellerId;
  listing.price = event.params.price;
  listing.status = "ACTIVE";
  listing.updatedAt = event.block.timestamp;
  listing.save();
}

export function handleBuyPriceCanceled(event: BuyPriceCanceled): void {
  let listingId = getTokenEntityId(event.params.nftContract, event.params.tokenId);
  let listing = Listing.load(listingId);

  if (listing != null) {
    listing.status = "CANCELLED";
    listing.updatedAt = event.block.timestamp;
    listing.save();
  }

  let token = Token.load(listingId);
  if (token != null) {
    token.isListed = false;
    token.save();
  }
}

export function handleBuyPriceAccepted(event: BuyPriceAccepted): void {
  let tokenEntityId = getTokenEntityId(event.params.nftContract, event.params.tokenId);

  let buyerId = event.params.buyer.toHexString();
  let sellerId = event.params.seller.toHexString();
  getUser(buyerId);
  getUser(sellerId);

  let token = getOrCreateToken(event.params.nftContract, event.params.tokenId, sellerId);
  token.owner = buyerId;
  token.isListed = false;
  token.save();

  let listing = Listing.load(tokenEntityId);
  if (listing != null) {
    listing.status = "SOLD";
    listing.updatedAt = event.block.timestamp;
    listing.save();
  }

  let saleId = event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
  let sale = new Sale(saleId);
  sale.token = tokenEntityId;
  sale.buyer = buyerId;
  sale.seller = sellerId;
  sale.price = event.params.creatorRev.plus(event.params.sellerRev).plus(event.params.totalFees);
  sale.timestamp = event.block.timestamp;
  sale.save();

  let stats = getProtocolStats();
  stats.totalVolume = stats.totalVolume.plus(sale.price);
  stats.saleCount = stats.saleCount.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleReserveAuctionCreated(event: ReserveAuctionCreated): void {
  let sellerId = event.params.seller.toHexString();
  getUser(sellerId);

  let token = getOrCreateToken(event.params.nftContract, event.params.tokenId, sellerId);
  token.isListed = false;
  token.owner = sellerId;
  token.save();

  let auctionEntityId = getAuctionEntityId(event.params.auctionId);
  let auction = new Auction(auctionEntityId);
  auction.auctionId = event.params.auctionId;
  auction.token = token.id;
  auction.seller = sellerId;
  auction.bidder = null;
  auction.reservePrice = event.params.reservePrice;
  auction.currentBid = null;
  auction.duration = event.params.duration;
  auction.extensionDuration = event.params.extensionDuration;
  auction.status = "ACTIVE";
  auction.createdAt = event.block.timestamp;
  auction.updatedAt = event.block.timestamp;
  auction.finalizedAt = null;
  auction.save();
}

export function handleReserveAuctionBidPlaced(event: ReserveAuctionBidPlaced): void {
  let auctionEntityId = getAuctionEntityId(event.params.auctionId);
  let auction = Auction.load(auctionEntityId);
  if (auction == null) {
    return;
  }

  let bidderId = event.params.bidder.toHexString();
  getUser(bidderId);

  auction.bidder = bidderId;
  auction.currentBid = event.params.amount;
  auction.updatedAt = event.block.timestamp;
  auction.save();

  let bidId = event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
  let bid = new Bid(bidId);
  bid.auction = auctionEntityId;
  bid.bidder = bidderId;
  bid.amount = event.params.amount;
  bid.endTime = event.params.endTime;
  bid.timestamp = event.block.timestamp;
  bid.save();
}

export function handleReserveAuctionFinalized(event: ReserveAuctionFinalized): void {
  let auctionEntityId = getAuctionEntityId(event.params.auctionId);
  let auction = Auction.load(auctionEntityId);
  if (auction == null) {
    return;
  }

  let bidderId = event.params.bidder.toHexString();
  getUser(bidderId);

  auction.bidder = bidderId;
  auction.status = "FINALIZED";
  auction.updatedAt = event.block.timestamp;
  auction.finalizedAt = event.block.timestamp;
  auction.save();

  let token = Token.load(auction.token);
  if (token != null) {
    token.owner = bidderId;
    token.isListed = false;
    token.save();
  }

  let saleId = event.transaction.hash.toHexString() + "-" + event.logIndex.toString();
  let sale = new Sale(saleId);
  sale.token = auction.token;
  sale.buyer = bidderId;
  sale.seller = event.params.seller.toHexString();
  sale.price = event.params.creatorRev.plus(event.params.sellerRev).plus(event.params.totalFees);
  sale.timestamp = event.block.timestamp;
  sale.save();

  let stats = getProtocolStats();
  stats.totalVolume = stats.totalVolume.plus(sale.price);
  stats.saleCount = stats.saleCount.plus(BigInt.fromI32(1));
  stats.save();
}

export function handleReserveAuctionCanceled(event: ReserveAuctionCanceled): void {
  let auctionEntityId = getAuctionEntityId(event.params.auctionId);
  let auction = Auction.load(auctionEntityId);
  if (auction == null) {
    return;
  }

  auction.status = "CANCELED";
  auction.updatedAt = event.block.timestamp;
  auction.save();
}
